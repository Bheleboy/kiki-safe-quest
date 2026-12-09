// Server-only: the one place an order becomes refunded. Used by the admin refund action and by
// the Yoco refund.succeeded webhook, so both paths do exactly the same steps, once per order.
import { admin } from './security.ts'
import { sendAppEmailNow } from './warrior-pass-server.ts'

const rand = (cents: number) => `R${(cents / 100).toFixed(2)}`
const reference = (id: string) => `KW-${String(id).slice(0, 8).toUpperCase()}`

export type RefundSource = 'admin' | 'webhook' | 'repair'
export type RefundOutcome = { applied: boolean; emailQueued: boolean }

/**
 * Marks a paid order refunded, revokes its entitlements, notifies the parent, sends the
 * order-refunded email (awaited) and writes the audit log. Never talks to Yoco.
 * Idempotent: the status change only matches status = 'paid', and nothing else runs unless
 * that change happened, so a second call (webhook after admin, or a retry) does nothing.
 */
export async function applyOrderRefund(opts: {
  orderId: string
  refundId: string | null
  source: RefundSource
  by?: string | null
  yocoStatus?: string | null
}): Promise<RefundOutcome> {
  const { data: order, error: readError } = await admin.from('orders')
    .select('id, user_id, kind, amount_cents, status, metadata').eq('id', opts.orderId).maybeSingle()
  if (readError) throw readError
  if (!order || order.status !== 'paid') return { applied: false, emailQueued: false }

  const nowIso = new Date().toISOString()
  const { data: changed, error: updateError } = await admin.from('orders').update({
    status: 'refunded', updated_at: nowIso,
    metadata: {
      ...(order.metadata ?? {}),
      refund: { id: opts.refundId, at: nowIso, by: opts.by ?? opts.source, source: opts.source, yoco_status: opts.yocoStatus ?? null },
    },
  }).eq('id', order.id).eq('status', 'paid').select('id')
  if (updateError) throw updateError
  if (!changed || changed.length === 0) return { applied: false, emailQueued: false }

  // From here the order is refunded. Each follow-up step logs its own failure and never throws,
  // because a retry would be skipped by the status guard above.
  const ref = reference(order.id)
  const step = async (name: string, run: () => PromiseLike<{ error: unknown }>) => {
    try {
      const { error } = await run()
      if (error) console.error(`refund step failed: ${name}`, order.id, error)
    } catch (e) {
      console.error(`refund step failed: ${name}`, order.id, e)
    }
  }
  await step('revoke entitlements', () =>
    admin.from('entitlements').update({ revoked_at: nowIso }).eq('order_id', order.id).is('revoked_at', null))
  await step('notification', () => admin.from('notifications').insert({
    user_id: order.user_id, type: 'warrior_pass_refunded', title: 'Refund processed',
    message: `We have refunded order ${ref}. Card refunds usually reach your account within 5 to 10 working days.`,
    related_id: order.id,
  }))

  let emailQueued = false
  try {
    const { data: u } = await admin.auth.admin.getUserById(order.user_id)
    if (u?.user?.email) {
      emailQueued = await sendAppEmailNow({
        to: u.user.email, template: 'order-refunded', idempotencyKey: `order-refunded-${order.id}`,
        data: { orderNumber: ref, amount: rand(order.amount_cents), kind: order.kind, bookFormat: (order.metadata as any)?.book_format === 'print' ? 'print' : null },
      })
    } else {
      console.error('refund email skipped: no email on account', order.id)
    }
  } catch (e) {
    console.error('refund step failed: email', order.id, e)
  }

  await step('audit log', () => admin.from('security_events').insert({
    event_type: opts.source === 'admin' ? 'admin_wp_refund' : 'payment_refunded',
    user_id: order.user_id,
    details: {
      order_id: order.id, amount_cents: order.amount_cents, refund_id: opts.refundId, source: opts.source,
      yoco_status: opts.yocoStatus ?? null, email_queued: emailQueued, ...(opts.by ? { admin_email: opts.by } : {}),
    },
  }))
  return { applied: true, emailQueued }
}
