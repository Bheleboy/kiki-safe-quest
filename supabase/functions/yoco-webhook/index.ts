// Yoco payment webhook. Public endpoint, no JWT: every request must carry a
// valid Standard Webhooks signature made with YOCO_WEBHOOK_SECRET.
// Idempotent through webhook_events. Fulfilment runs in one database transaction.
import { admin, json, logEvent } from '../_shared/security.ts'
import { lineAmountLabel, lineLabel, verifyWebhookSignature } from '../_shared/warrior-pass.ts'
import { receiptBusinessName, sendAppEmail, yocoPaymentsConfig } from '../_shared/warrior-pass-server.ts'
import { applyOrderRefund } from '../_shared/warrior-refund.ts'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const rand = (cents: number) => `R${(cents / 100).toFixed(2)}`

async function findOrder(meta: Record<string, unknown>) {
  const cols = 'id, user_id, kind, amount_cents, currency, status, provider_checkout_id, included_kit_child_id, extra_kit_child_ids, metadata'
  if (typeof meta.order_id === 'string' && UUID.test(meta.order_id)) {
    const { data, error } = await admin.from('orders').select(cols).eq('id', meta.order_id).maybeSingle()
    if (error) throw error
    if (data) return data
  }
  if (typeof meta.checkoutId === 'string' && meta.checkoutId) {
    const { data, error } = await admin.from('orders').select(cols).eq('provider_checkout_id', meta.checkoutId).maybeSingle()
    if (error) throw error
    if (data) return data
  }
  return null
}

async function sendReceipt(order: any) {
  const [{ data: userRes }, { data: kids }, businessName] = await Promise.all([
    admin.auth.admin.getUserById(order.user_id),
    admin.from('children').select('id, first_name').eq('parent_id', order.user_id),
    receiptBusinessName(),
  ])
  const to = userRes?.user?.email
  if (!to) return
  const names = new Map((kids ?? []).map((k) => [k.id, k.first_name]))
  const lines: any[] = Array.isArray(order.metadata?.lines) ? order.metadata.lines : []
  const items = lines.map((l) => {
    const who = l.child_id ? names.get(l.child_id) : null
    // Older orders put the included kit on the pass line.
    const label = l.type === 'family_pass' && who
      ? `${lineLabel(l, null, order.metadata?.launch_price === true)}, Armour Kit for ${who}`
      : lineLabel(l, who, order.metadata?.launch_price === true)
    return { label, amount: lineAmountLabel(l) }
  })
  const hasKits = lines.some((l) => l.type === 'extra_kit' || (l.type === 'family_pass' && l.child_id))
  sendAppEmail({
    to,
    template: 'warrior-pass-receipt',
    idempotencyKey: `warrior-pass-receipt-${order.id}`,
    data: {
      orderNumber: `KW-${String(order.id).slice(0, 8).toUpperCase()}`,
      kind: order.kind,
      bookFormat: order.metadata?.book_format === 'print' ? 'print' : null,
      hasKits,
      businessName,
      items,
      amount: rand(order.amount_cents),
      date: new Date().toLocaleDateString('en-ZA', { timeZone: 'Africa/Johannesburg', day: 'numeric', month: 'long', year: 'numeric' }),
    },
  })
}

async function handleSucceeded(event: any) {
  const p = event?.payload ?? {}
  const meta = (p.metadata && typeof p.metadata === 'object') ? p.metadata : {}
  const order = await findOrder(meta)
  if (!order) {
    console.error('yoco webhook: order not found', event?.id)
    logEvent({ event_type: 'payment_order_not_found', details: { event_id: event?.id, payment_id: p.id ?? null } })
    return
  }
  const checkoutMismatch = typeof meta.checkoutId === 'string' && order.provider_checkout_id && meta.checkoutId !== order.provider_checkout_id
  if (checkoutMismatch || p.amount !== order.amount_cents || p.currency !== order.currency) {
    console.error('yoco webhook: amount, currency or checkout mismatch', order.id)
    logEvent({
      user_id: order.user_id, event_type: 'payment_mismatch',
      details: { order_id: order.id, event_id: event?.id, amount: p.amount ?? null, currency: p.currency ?? null },
    })
    return
  }
  // A refunded order is settled: a late or repeated payment event must never reopen it.
  if (order.status === 'refunded') {
    console.error('yoco webhook: payment event for a refunded order ignored', order.id)
    logEvent({ user_id: order.user_id, event_type: 'payment_after_refund_ignored', details: { order_id: order.id, event_id: event?.id } })
    return
  }
  const paymentId = typeof p.id === 'string' ? p.id : null
  const { data: newlyPaid, error } = await admin.rpc('fulfill_warrior_pass_order', { _order_id: order.id, _payment_id: paymentId })
  if (error) throw error
  if (newlyPaid === true) {
    logEvent({ user_id: order.user_id, event_type: 'payment_succeeded', details: { order_id: order.id, mode: p.mode ?? null } })
    await sendReceipt(order)
  }
}

async function handleFailed(event: any) {
  const p = event?.payload ?? {}
  const order = await findOrder((p.metadata && typeof p.metadata === 'object') ? p.metadata : {})
  if (!order) return
  const { error } = await admin.from('orders').update({ status: 'failed', updated_at: new Date().toISOString() })
    .eq('id', order.id).eq('status', 'pending')
  if (error) throw error
}

/** Yoco confirmed a refund: the order becomes refunded through the shared helper (once per order). */
async function handleRefundSucceeded(event: any) {
  const p = event?.payload ?? {}
  const meta = (p.metadata && typeof p.metadata === 'object') ? p.metadata : {}
  const order = await findOrder(meta)
  if (!order) {
    console.error('yoco webhook: refund order not found', event?.id)
    logEvent({ event_type: 'refund_order_not_found', details: { event_id: event?.id, refund_id: p.id ?? null } })
    return
  }
  if (order.status === 'refunded') return
  const checkoutMismatch = typeof meta.checkoutId === 'string' && order.provider_checkout_id && meta.checkoutId !== order.provider_checkout_id
  // Only full refunds are issued from this site. Anything else is left for a person to look at.
  if (checkoutMismatch || p.amount !== order.amount_cents || p.currency !== order.currency) {
    console.error('yoco webhook: refund amount, currency or checkout mismatch', order.id)
    logEvent({
      user_id: order.user_id, event_type: 'refund_mismatch',
      details: { order_id: order.id, event_id: event?.id, amount: p.amount ?? null, currency: p.currency ?? null },
    })
    return
  }
  const refundId = typeof p.id === 'string' && p.id ? p.id : null
  const outcome = await applyOrderRefund({
    orderId: order.id, refundId, source: 'webhook', yocoStatus: typeof p.status === 'string' ? p.status.slice(0, 40) : null,
  })
  console.log('yoco webhook: refund handled', JSON.stringify({ order_id: order.id, applied: outcome.applied, email_queued: outcome.emailQueued }))
}

/** Yoco could not complete a refund: the order stays paid and the failure is logged. */
async function handleRefundFailed(event: any) {
  const p = event?.payload ?? {}
  const order = await findOrder((p.metadata && typeof p.metadata === 'object') ? p.metadata : {})
  console.error('yoco webhook: refund failed', JSON.stringify({ event_id: event?.id ?? null, order_id: order?.id ?? null }))
  logEvent({
    user_id: order?.user_id ?? null, event_type: 'refund_failed',
    details: { order_id: order?.id ?? null, event_id: event?.id ?? null, refund_id: typeof p.id === 'string' ? p.id : null },
  })
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ error: 'method_not_allowed' }, 405)
  const { configured, webhookSecret } = await yocoPaymentsConfig()
  if (!configured) return json({ error: 'payments_not_configured' }, 503)

  const raw = await req.text()
  const valid = await verifyWebhookSignature({
    secret: webhookSecret,
    id: req.headers.get('webhook-id'),
    timestamp: req.headers.get('webhook-timestamp'),
    signatureHeader: req.headers.get('webhook-signature'),
    body: raw,
  })
  if (!valid) return json({ error: 'invalid_signature' }, 401)

  let event: any
  try { event = JSON.parse(raw) } catch { return json({ error: 'invalid_body' }, 400) }
  const eventId = (typeof event?.id === 'string' && event.id) || req.headers.get('webhook-id')!
  const type = typeof event?.type === 'string' ? event.type : null

  const { error: insertError } = await admin.from('webhook_events').insert({ id: eventId, provider: 'yoco', type, payload: event })
  if (insertError) {
    if (insertError.code === '23505') return json({ ok: true, duplicate: true })
    console.error('webhook_events insert failed', insertError)
    return json({ error: 'server_error' }, 500)
  }

  try {
    if (type === 'payment.succeeded') await handleSucceeded(event)
    else if (type === 'payment.failed') await handleFailed(event)
    else if (type === 'refund.succeeded') await handleRefundSucceeded(event)
    else if (type === 'refund.failed') await handleRefundFailed(event)
    return json({ ok: true })
  } catch (e) {
    console.error('yoco webhook processing failed', e)
    // Let Yoco retry: forget the event so the retry is processed.
    await admin.from('webhook_events').delete().eq('id', eventId)
    return json({ error: 'server_error' }, 500)
  }
})
