import { useCallback, useEffect, useMemo, useState } from "react";
import { Gift } from "lucide-react";
import { PENDING_SHIPMENT_STATUSES, SHIPPABLE_STATUSES, REFUND_CHECK_LABEL, parcelNeedsRefundCheck, pendingShipmentsCsv, type BookParcelRow, type OrgShipmentRow, type RewardRow } from "../../../../supabase/functions/_shared/warrior-admin";
import { KIT_STATUS } from "@/lib/warriorPass";
import { cardCls, downloadCsv, field, fmtDate, h3Cls, pillOutline, pillPrimary, useAdminOrders } from "./adminOrdersApi";

type OrgShipment = OrgShipmentRow & {
  batch_id: string; contact_name: string | null; contact_phone: string | null; courier: string | null; waybill: string | null;
  tracking_url: string | null; waiting_for_restock: boolean; stock_taken: boolean; shipped_at: string | null; delivered_at: string | null; created_at: string;
};
const ORG_STATUS: Record<string, string> = { draft: "To pack", packed: "Packed", in_transit: "Sent", delivered: "Delivered" };

type Bonus = {
  id: string; user_id: string; note: string | null; status: "owed" | "added_to_shipment" | "handed_over"; shipment_id: string | null;
  created_at: string; parent_name: string | null; parent_email: string | null;
  open_shipments: { id: string; status: string; created_at: string }[];
};

type Item = RewardRow & {
  kit_id: string; shipment_id: string | null; delivery_point: string | null; courier: string | null; waybill: string | null;
  tracking_url: string | null; shipped_at: string | null; delivered_at: string | null; earned_at: string | null; order_status: string | null;
};
type Group = { group_id: string; items: Item[] };

const SHIPMENT_LABEL: Record<string, string> = {
  draft: "Ready to pack", submitted: "Submitted", booked: "Booked", collected: "Collected",
  in_transit: "Sent", delivered: "Delivered", failed: "Delivery failed",
};

export default function RewardsTab() {
  const { call, ready } = useAdminOrders();
  const [groups, setGroups] = useState<Group[]>([]);
  const [lockedCount, setLockedCount] = useState(0);
  const [books, setBooks] = useState<BookParcelRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [orgRows, setOrgRows] = useState<OrgShipment[]>([]);
  const [orgStock, setOrgStock] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [r, o] = await Promise.all([
      call<{ groups: Group[]; locked_count: number; books?: BookParcelRow[] }>({ action: "list_rewards" }),
      call<{ rows: OrgShipment[]; kits_in_stock: number | null }>({ action: "list_org_shipments" }),
    ]);
    setLoading(false);
    if (o.ok) { setOrgRows(o.data.rows); setOrgStock(o.data.kits_in_stock); }
    if (!r.ok) { setError(r.message); return; }
    setError("");
    setGroups(r.data.groups);
    setLockedCount(r.data.locked_count);
    setBooks(Array.isArray(r.data.books) ? r.data.books : []);
  }, [call]);

  useEffect(() => { if (ready) void load(); }, [ready, load]);

  const isOpen = (g: Group) => g.items.some((i) => i.kit_status !== "delivered" && i.shipment_status !== "in_transit");
  const visible = useMemo(() => (showAll ? groups : groups.filter(isOpen)), [groups, showAll]);
  const allItems = groups.flatMap((g) => g.items);
  const orgPending = orgRows.filter((o) => o.status === "draft" || o.status === "packed").length;
  const pendingCount = allItems.filter((i) => i.shipment_status && PENDING_SHIPMENT_STATUSES.includes(i.shipment_status)).length + orgPending + books.filter((b) => b.shipment_status === "draft").length;

  return (
    <div className="space-y-6">
      <div className={`${cardCls} flex flex-col sm:flex-row sm:items-center gap-3`}>
        <div className="flex-1 font-body text-sm text-charcoal/80">
          <p><span className="font-bold text-charcoal">{pendingCount}</span> parcel{pendingCount === 1 ? "" : "s"} to pack. {lockedCount} kit{lockedCount === 1 ? "" : "s"} still locked until those children finish the course.</p>
        </div>
        <label className="flex items-center gap-2 font-body text-sm text-charcoal/80 min-h-11">
          <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} className="w-4 h-4" /> Show sent and delivered
        </label>
        <button type="button" className={pillOutline} disabled={pendingCount === 0}
          onClick={() => downloadCsv(`kiki-parcels-${new Date().toISOString().slice(0, 10)}.csv`, pendingShipmentsCsv([...allItems, ...books], orgRows))}>
          Export parcels to pack
        </button>
      </div>

      <BookParcels rows={books} showAll={showAll} onChanged={load} />

      <OrgDeliveries rows={orgRows} stock={orgStock} showAll={showAll} onChanged={load} />

      <BonusPanel onChanged={load} />

      {error && <p className="font-body text-sm text-destructive">{error}</p>}
      {loading && <p className="font-body text-sm text-charcoal/70">Loading rewards...</p>}
      {!loading && visible.length === 0 && !error && <p className="font-body text-sm text-charcoal/70">Nothing to send right now.</p>}
      {visible.map((g) => <GroupCard key={g.group_id} group={g} onDone={load} />)}
    </div>
  );
}

function GroupCard({ group, onDone }: { group: Group; onDone: () => void }) {
  const { call } = useAdminOrders();
  const first = group.items[0];
  const shippable = group.items.filter((i) => i.shipment_id && i.shipment_status && SHIPPABLE_STATUSES.includes(i.shipment_status));
  const sent = group.items.filter((i) => i.shipment_id && i.shipment_status === "in_transit");
  const [courier, setCourier] = useState("The Courier Guy");
  const [waybill, setWaybill] = useState("");
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  const run = async (action: "mark_shipped" | "mark_delivered", items: Item[]) => {
    setBusy(true); setMsg("");
    const r = await call({
      action, shipment_ids: items.map((i) => i.shipment_id),
      ...(action === "mark_shipped" ? { courier, waybill, tracking_url: tracking || null } : {}),
    });
    setBusy(false);
    if (!r.ok) { setMsg(r.message); return; }
    onDone();
  };

  return (
    <article className={cardCls}>
      <div className="flex flex-col sm:flex-row sm:items-start gap-2 mb-3">
        <div className="flex-1 min-w-0">
          <h3 className={`${h3Cls} mb-1`}>{first.parent_name || "Family"}</h3>
          <p className="font-body text-xs text-charcoal/60 break-all">{first.parent_email}</p>
        </div>
        <div className="font-body text-sm text-charcoal/80 sm:text-right">
          <p className="font-display uppercase text-[11px] tracking-widest text-charcoal/60">{first.delivery_method === "locker" ? "Courier Guy locker" : "Delivery address"}</p>
          <p className="break-words">{first.delivery_point || "No delivery details yet"}</p>
          {first.recipient_name && <p className="text-xs text-charcoal/60">{first.recipient_name}, {first.phone}</p>}
        </div>
      </div>

      <ul className="space-y-2 mb-4">
        {group.items.map((i) => (
          <li key={i.kit_id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/15 px-4 py-3 font-body text-sm">
            <span className="text-charcoal font-medium">{i.child_name || "Child"}</span>
            <span className="text-charcoal/70 text-right">
              {i.shipment_status ? SHIPMENT_LABEL[i.shipment_status] ?? i.shipment_status : KIT_STATUS[i.kit_status] ?? i.kit_status}
              {i.earned_at && <span className="block text-xs text-charcoal/50">Earned {fmtDate(i.earned_at)}</span>}
              {i.waybill && <span className="block text-xs text-charcoal/50">{i.courier} {i.waybill}</span>}
              {parcelNeedsRefundCheck(i) && <span className="block text-xs text-destructive font-bold">{REFUND_CHECK_LABEL}</span>}
            </span>
          </li>
        ))}
      </ul>

      {group.items.some((i) => (i.bonus_pendants ?? 0) > 0) && (
        <p className="mb-4 flex items-center gap-2 rounded-xl bg-primary/10 px-4 py-3 font-body text-sm text-charcoal">
          <Gift size={16} className="text-primary shrink-0" />
          Include {group.items.reduce((n, i) => n + (i.bonus_pendants ?? 0), 0)} Armour of God pendant set{group.items.reduce((n, i) => n + (i.bonus_pendants ?? 0), 0) === 1 ? "" : "s"} in this parcel.
        </p>
      )}

      {shippable.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input className={field} aria-label="Courier" placeholder="Courier" value={courier} onChange={(e) => setCourier(e.target.value)} />
          <input className={field} aria-label="Waybill number" placeholder="Waybill number" value={waybill} onChange={(e) => setWaybill(e.target.value)} />
          <input className={field} aria-label="Tracking link" placeholder="https://tracking link" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <button type="button" className={pillPrimary} disabled={busy || !courier || !waybill} onClick={() => run("mark_shipped", shippable)}>{busy ? "Saving..." : "Mark sent"}</button>
        </div>
      )}
      {sent.length > 0 && (
        <button type="button" className={`${pillOutline} mt-2`} disabled={busy} onClick={() => run("mark_delivered", sent)}>Mark delivered</button>
      )}
      {shippable.length === 0 && sent.length === 0 && group.items.some((i) => i.kit_status === "address_needed") && (
        <p className="font-body text-sm text-charcoal/70">Waiting for the parent to add delivery details.</p>
      )}
      {msg && <p className="font-body text-sm text-destructive mt-2">{msg}</p>}
    </article>
  );
}

const BONUS_LABEL: Record<Bonus["status"], string> = { owed: "Owed", added_to_shipment: "In a parcel", handed_over: "Handed over" };

/** Bonus six-piece pendant sets the client gives to selected families. Parents never see these on the site. */
function BonusPanel({ onChanged }: { onChanged: () => void }) {
  const { call, ready } = useAdminOrders();
  const [list, setList] = useState<Bonus[]>([]);
  const [stock, setStock] = useState<number | null>(null);
  const [email, setEmail] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [showDone, setShowDone] = useState(false);
  const [pick, setPick] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    const r = await call<{ bonuses: Bonus[]; pendant_sets_in_stock: number | null }>({ action: "list_bonuses" });
    if (!r.ok) { setMsg(r.message); return; }
    setList(r.data.bonuses);
    setStock(r.data.pendant_sets_in_stock);
  }, [call]);
  useEffect(() => { if (ready) void load(); }, [ready, load]);

  const act = async (body: Record<string, unknown>, ok: string) => {
    setBusy(true); setMsg("");
    const r = await call(body);
    setBusy(false);
    if (!r.ok) { setMsg(r.message); return false; }
    setMsg(ok);
    await load();
    onChanged();
    return true;
  };

  const award = async () => {
    if (await act({ action: "award_bonus", email: email.trim(), note: note.trim() }, "Pendant set awarded.")) { setEmail(""); setNote(""); }
  };

  const shown = showDone ? list : list.filter((b) => b.status === "owed");
  return (
    <section className={cardCls}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-3">
        <h3 className={`${h3Cls} mb-0 flex-1`}>Bonus pendants</h3>
        <p className="font-body text-sm text-charcoal/70">{stock === null ? "Stock not set" : `${stock} set${stock === 1 ? "" : "s"} in stock`}</p>
      </div>
      <p className="font-body text-sm text-charcoal/70 mb-3">Six-piece Armour of God pendant sets for families chosen at activations and live sign-ups. Families do not see this on the site.</p>
      <div className="grid sm:grid-cols-[2fr_2fr_auto] gap-2 mb-4">
        <input type="email" className={field} placeholder="Parent email" aria-label="Parent email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className={field} placeholder="Note, for example where you met them" aria-label="Note" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
        <button type="button" className={pillPrimary} disabled={busy || !email.includes("@") || stock === 0} onClick={award}>Award a set</button>
      </div>
      {stock === 0 && <p className="font-body text-sm text-destructive mb-3">No pendant sets are left in stock.</p>}
      <label className="flex items-center gap-2 font-body text-sm text-charcoal/80 min-h-11">
        <input type="checkbox" checked={showDone} onChange={(e) => setShowDone(e.target.checked)} className="w-4 h-4" /> Show all, including sent and handed over
      </label>
      {shown.length === 0 ? (
        <p className="font-body text-sm text-charcoal/70">No pendant sets owed right now.</p>
      ) : (
        <ul className="space-y-2">
          {shown.map((b) => (
            <li key={b.id} className="rounded-xl border border-primary/15 px-4 py-3 font-body text-sm flex flex-col lg:flex-row lg:items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-charcoal font-medium">{b.parent_name || "Family"} <span className="text-charcoal/60 font-normal break-all">{b.parent_email}</span></p>
                <p className="text-xs text-charcoal/60">{BONUS_LABEL[b.status]}, awarded {fmtDate(b.created_at)}{b.note ? `. ${b.note}` : ""}</p>
              </div>
              {b.status === "owed" && b.open_shipments.length > 0 && (
                <div className="flex gap-2">
                  <select className={field} aria-label="Parcel" value={pick[b.id] ?? b.open_shipments[0].id} onChange={(e) => setPick({ ...pick, [b.id]: e.target.value })}>
                    {b.open_shipments.map((s) => <option key={s.id} value={s.id}>Parcel from {fmtDate(s.created_at)} ({SHIPMENT_LABEL[s.status] ?? s.status})</option>)}
                  </select>
                  <button type="button" className={pillOutline} disabled={busy}
                    onClick={() => act({ action: "attach_bonus", bonus_id: b.id, shipment_id: pick[b.id] ?? b.open_shipments[0].id }, "Added to the parcel.")}>Add to parcel</button>
                </div>
              )}
              {b.status !== "handed_over" && (
                <button type="button" className={pillOutline} disabled={busy} onClick={() => act({ action: "mark_bonus_handed_over", bonus_id: b.id }, "Marked as handed over.")}>Mark handed over</button>
              )}
            </li>
          ))}
        </ul>
      )}
      {msg && <p className="font-body text-sm text-charcoal/80 mt-2">{msg}</p>}
    </section>
  );
}

const BOOK_STATUS: Record<string, string> = { draft: "To pack", in_transit: "Sent", delivered: "Delivered" };

/** Printed book parcels: one per paid book order. Each book is its own line item. */
function BookParcels({ rows, showAll, onChanged }: { rows: BookParcelRow[]; showAll: boolean; onChanged: () => void }) {
  const visible = showAll ? rows : rows.filter((b) => b.shipment_status === "draft");
  return (
    <section className={cardCls}>
      <h3 className={h3Cls}>Printed books</h3>
      {visible.length === 0 ? (
        <p className="font-body text-sm text-charcoal/70">No printed books to send.</p>
      ) : (
        <ul className="space-y-3">{visible.map((b) => <BookCard key={b.book_shipment_id} b={b} onChanged={onChanged} />)}</ul>
      )}
    </section>
  );
}

function BookCard({ b, onChanged }: { b: BookParcelRow; onChanged: () => void }) {
  const { call } = useAdminOrders();
  const [courier, setCourier] = useState("The Courier Guy");
  const [waybill, setWaybill] = useState("");
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true); setMsg("");
    const r = await call({ action, id: b.book_shipment_id, ...extra });
    setBusy(false);
    if (!r.ok) { setMsg(r.message); return; }
    onChanged();
  };
  const address = b.delivery_method === "locker"
    ? b.delivery_point
    : [b.address_line1, b.address_line2, b.suburb, b.city, b.province, b.postal_code].filter(Boolean).join(", ");
  return (
    <li className="rounded-xl border border-primary/15 px-4 py-3 font-body text-sm space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-charcoal font-medium">{b.child_name}</p>
          <p className="text-xs text-charcoal/60 break-all">{b.parent_name || "Family"}, {b.parent_email}. Order {b.order_reference}, paid {fmtDate(b.created_at)}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-charcoal/80">{BOOK_STATUS[b.shipment_status ?? ""] ?? b.shipment_status}</p>
          {b.waybill && <p className="text-xs text-charcoal/50">{b.courier} {b.waybill}</p>}
          {parcelNeedsRefundCheck(b) && <p className="text-xs text-destructive font-bold">{REFUND_CHECK_LABEL}</p>}
        </div>
      </div>
      <div className="text-charcoal/80 break-words">
        <p className="font-display uppercase text-[11px] tracking-widest text-charcoal/60">{b.delivery_method === "locker" ? "Courier Guy locker" : "Delivery address"}</p>
        <p>{b.recipient_name}{b.phone ? `, ${b.phone}` : ""}</p>
        <p>{address || "No delivery details yet"}</p>
      </div>
      {b.shipment_status === "draft" && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input className={field} aria-label="Courier" placeholder="Courier" value={courier} onChange={(e) => setCourier(e.target.value)} />
          <input className={field} aria-label="Waybill number" placeholder="Waybill number" value={waybill} onChange={(e) => setWaybill(e.target.value)} />
          <input className={field} aria-label="Tracking link" placeholder="https://tracking link" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <button type="button" className={pillPrimary} disabled={busy || !courier || !waybill} onClick={() => run("book_mark_sent", { courier, waybill, tracking_url: tracking || null })}>{busy ? "Saving..." : "Mark sent"}</button>
        </div>
      )}
      {b.shipment_status === "in_transit" && (
        <button type="button" className={pillOutline} disabled={busy} onClick={() => run("book_mark_delivered")}>Mark delivered</button>
      )}
      {msg && <p className="text-sm text-destructive">{msg}</p>}
    </li>
  );
}

/** Organisation parcels: one per batch, carrying every kit for that organisation. */
function OrgDeliveries({ rows, stock, showAll, onChanged }: { rows: OrgShipment[]; stock: number | null; showAll: boolean; onChanged: () => void }) {
  const visible = showAll ? rows : rows.filter((o) => o.status !== "delivered" && o.status !== "in_transit");
  return (
    <section className={cardCls}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-2 mb-3">
        <h3 className={`${h3Cls} mb-0 flex-1`}>Organisation deliveries</h3>
        <p className="font-body text-sm text-charcoal/70">{stock === null ? "Kit stock not set" : `${stock} kit${stock === 1 ? "" : "s"} in stock`}</p>
      </div>
      {visible.length === 0 ? (
        <p className="font-body text-sm text-charcoal/70">No organisation parcels to send.</p>
      ) : (
        <ul className="space-y-3">{visible.map((o) => <OrgCard key={o.id} o={o} onChanged={onChanged} />)}</ul>
      )}
    </section>
  );
}

function OrgCard({ o, onChanged }: { o: OrgShipment; onChanged: () => void }) {
  const { call } = useAdminOrders();
  const [courier, setCourier] = useState("The Courier Guy");
  const [waybill, setWaybill] = useState("");
  const [tracking, setTracking] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const run = async (action: string, extra: Record<string, unknown> = {}) => {
    setBusy(true); setMsg("");
    const r = await call({ action, id: o.id, ...extra });
    setBusy(false);
    if (!r.ok) { setMsg(r.message); return; }
    onChanged();
  };
  const address = [o.address_line1, o.address_line2, o.suburb, o.city, o.province, o.postal_code].filter(Boolean).join(", ");
  return (
    <li className="rounded-xl border border-primary/15 px-4 py-3 font-body text-sm space-y-3">
      <div className="flex flex-col sm:flex-row sm:items-start gap-2">
        <div className="flex-1 min-w-0">
          <p className="text-charcoal font-medium">{o.organisation || o.batch_name} <span className="text-charcoal/60 font-normal">{o.batch_name && o.organisation ? `(${o.batch_name})` : ""}</span></p>
          <p className="text-xs text-charcoal/60 break-all">{[o.contact_name, o.contact_email, o.contact_phone].filter(Boolean).join(", ")}</p>
        </div>
        <div className="sm:text-right">
          <p className="font-display uppercase text-[11px] tracking-widest text-charcoal/60">{o.quantity} Armour Kit{o.quantity === 1 ? "" : "s"}{o.pendant_sets ? `, ${o.pendant_sets} pendant set${o.pendant_sets === 1 ? "" : "s"}` : ""}</p>
          <p className="text-charcoal/80">{o.waiting_for_restock && o.status === "draft" ? "Waiting for restock" : ORG_STATUS[o.status] ?? o.status}</p>
          {o.waybill && <p className="text-xs text-charcoal/50">{o.courier} {o.waybill}</p>}
        </div>
      </div>
      <p className="text-charcoal/80 break-words">{o.recipient_name}{o.phone ? `, ${o.phone}` : ""}<br />{address}</p>
      {o.status === "draft" && (
        <button type="button" className={pillPrimary} disabled={busy} onClick={() => run("org_mark_packed")}>{busy ? "Saving..." : "Mark packed"}</button>
      )}
      {o.status === "packed" && (
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input className={field} aria-label="Courier" placeholder="Courier" value={courier} onChange={(e) => setCourier(e.target.value)} />
          <input className={field} aria-label="Waybill number" placeholder="Waybill number" value={waybill} onChange={(e) => setWaybill(e.target.value)} />
          <input className={field} aria-label="Tracking link" placeholder="https://tracking link" value={tracking} onChange={(e) => setTracking(e.target.value)} />
          <button type="button" className={pillPrimary} disabled={busy || !courier || !waybill} onClick={() => run("org_mark_sent", { courier, waybill, tracking_url: tracking || null })}>Mark sent</button>
        </div>
      )}
      {o.status === "in_transit" && (
        <button type="button" className={pillOutline} disabled={busy} onClick={() => run("org_mark_delivered")}>Mark delivered</button>
      )}
      {msg && <p className="text-sm text-destructive">{msg}</p>}
    </li>
  );
}
