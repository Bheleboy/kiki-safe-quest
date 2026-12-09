import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { Download, ExternalLink, Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Eyebrow } from "@/components/ui/editorial";
import { callFn, useAuth } from "@/hooks/useAuth";
import { useCourseAccess } from "@/hooks/useCourseAccess";
import { usePurchaseLock } from "@/components/security/usePurchaseLock";
import { supabase } from "@/integrations/supabase/client";
import { BOOK_STORES, BOOK_TITLE, SHOW_BOOK_STORE_LINKS } from "@/data/bookStores";
import { BookCover } from "@/components/book/BookCover";
import { DeliveryFields, deliveryFromProfile, deliveryLooksComplete, EMPTY_DELIVERY, type DeliveryValues } from "./DeliveryFields";
import { BOOK_PARCEL_STATUS, BOOK_SOLD_OUT, checkoutErrorMessage, formatDeliveryFee, formatRand, savePassReturnPath } from "@/lib/warriorPass";

interface BookParcel { id: string; status: string; courier: string | null; waybill: string | null; created_at: string }

/**
 * Parent-only Family library. Offers the printed book (posted, one copy per order) while the
 * paywall is on or an admin is previewing. A family that bought the PDF earlier keeps its download.
 * Prices, the delivery form and the Buy button only show after a fresh parent PIN (admins too).
 */
export function FamilyLibraryCard() {
  const { user, profile, session } = useAuth();
  const token = session?.access_token;
  const location = useLocation();
  const access = useCourseAccess(user?.id, profile?.is_admin);
  const lock = usePurchaseLock();
  const [owned, setOwned] = useState<boolean | undefined>(undefined);
  const [parcels, setParcels] = useState<BookParcel[]>([]);
  const [price, setPrice] = useState<number | null>(null);
  const [fees, setFees] = useState<{ locker: number | null; door: number | null }>({ locker: null, door: null });
  const [soldOut, setSoldOut] = useState(false);
  const [paymentsReady, setPaymentsReady] = useState(false);
  const [method, setMethod] = useState<"door" | "locker">("door");
  const [fields, setFields] = useState<DeliveryValues>(EMPTY_DELIVERY);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState("");
  const [checkoutOff, setCheckoutOff] = useState(false);
  const [quoted, setQuoted] = useState(false);

  // Same rule as the book page: the printed book is offered only while payments are live or an admin previews.
  const purchasable = access.paywallActive || access.isPreview;
  // The quote came back without a book price: the book is not for sale at the moment.
  const notForSale = quoted && price === null;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    // PDF bought before the printed book: the family keeps the download.
    supabase.from("entitlements").select("id").eq("user_id", user.id).eq("kind", "book").is("revoked_at", null).maybeSingle()
      .then(({ data, error: e }) => { if (!cancelled) setOwned(!e && !!data); }, () => { if (!cancelled) setOwned(false); });
    // Printed books this family ordered. A refunded order is left out. Errors show nothing.
    void (async () => {
      try {
        const { data } = await supabase.from("book_shipments").select("id, status, courier, waybill, created_at, orders(status)")
          .eq("user_id", user.id).order("created_at", { ascending: false }).limit(10);
        if (cancelled || !Array.isArray(data)) return;
        setParcels(data.filter((p: any) => p?.orders?.status !== "refunded" && typeof p?.id === "string") as BookParcel[]);
      } catch { /* nothing to show */ }
    })();
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!token || !purchasable) return;
    let cancelled = false;
    callFn("create-checkout", { action: "quote" }, token)
      .then((r) => {
        if (cancelled) return;
        setQuoted(true);
        if (!r.ok) return;
        setPrice(typeof r.data?.price?.book_cents === "number" ? r.data.price.book_cents : null);
        setFees({
          locker: typeof r.data?.price?.delivery_locker_cents === "number" ? r.data.price.delivery_locker_cents : null,
          door: typeof r.data?.price?.delivery_door_cents === "number" ? r.data.price.delivery_door_cents : null,
        });
        setSoldOut(r.data?.book_sold_out === true);
        setPaymentsReady(r.data?.payments_configured === true);
        if (r.data?.delivery) {
          const d = deliveryFromProfile(r.data.delivery);
          setMethod(d.method);
          setFields(d.values);
        }
      })
      .catch(() => { if (!cancelled) setQuoted(true); });
    return () => { cancelled = true; };
  }, [token, purchasable]);

  useEffect(() => {
    if (user && (location.hash === "#family-library" || location.hash === "#family-library-buy")) {
      setTimeout(() => document.getElementById("family-library")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    }
  }, [user, location.hash]);

  // Arriving from the book page's "Buy the printed book": open the parent PIN prompt once.
  // The price, delivery form and Buy button still only show after the PIN.
  const askedFromBookPage = useRef(false);
  useEffect(() => {
    if (!purchasable || !quoted || notForSale || soldOut || location.hash !== "#family-library-buy" || askedFromBookPage.current) return;
    askedFromBookPage.current = true;
    lock.unlock("Enter your parent PIN to see the book price.");
  }, [purchasable, quoted, notForSale, soldOut, location.hash, lock.unlock]);

  useEffect(() => { if (!lock.unlocked) { setConsent(false); setError(""); } }, [lock.unlocked]);

  if (!user || owned === undefined) return null;
  // Payments off and nothing this family owns or ordered: nothing to show.
  if (!owned && !purchasable && parcels.length === 0) return null;

  async function download() {
    setError("");
    setDownloading(true);
    try {
      const r = await callFn("library-link", {}, token);
      if (r.ok && typeof r.data?.url === "string") { window.location.assign(r.data.url); return; }
      setError(r.data?.error === "book_not_available"
        ? "The download is being prepared. Please try again a little later."
        : checkoutErrorMessage(r.data));
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setDownloading(false);
    }
  }

  async function buy(freshPin?: string) {
    setError("");
    const pin = freshPin ?? lock.pin;
    if (!pin) return;
    setBusy(true);
    try {
      const r = await callFn("create-checkout", {
        action: "checkout", kind: "book", pin, consent: true, delivery: { method, ...fields },
      }, token);
      if (r.ok && typeof r.data?.redirectUrl === "string") {
        savePassReturnPath(`/parent${location.search}`);
        window.location.assign(r.data.redirectUrl);
        return;
      }
      setBusy(false);
      if (r.status === 503 && r.data?.error === "payments_not_configured") { setCheckoutOff(true); return; }
      if (r.data?.error === "book_not_available") { setPrice(null); return; }
      if (r.data?.error === "book_sold_out") { setSoldOut(true); return; }
      if (r.data?.error === "pin_required") {
        lock.unlock(r.data?.message || "Enter your parent PIN to pay securely.", (p) => { void buy(p); });
        return;
      }
      setError(checkoutErrorMessage(r.data));
    } catch {
      setBusy(false);
      setError("Could not reach the server. Please try again.");
    }
  }

  const unavailable = (label: string) => (
    <Button variant="ghost" disabled className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest disabled:opacity-60">
      <Lock className="w-4 h-4 mr-2" />{label}
    </Button>
  );

  const fee = method === "locker" ? fees.locker : fees.door;
  const total = (price ?? 0) + (fee ?? 0);
  const canPay = !busy && consent && price !== null && fee !== null && deliveryLooksComplete(method, fields);

  return (
    <div id="family-library" className="card-kiki space-y-4 scroll-mt-24">
      {lock.dialog}
      <div>
        <Eyebrow>For the whole family</Eyebrow>
        <h2 className="font-display text-base font-bold text-charcoal uppercase tracking-wide">Family library</h2>
      </div>
      <div className="flex gap-4 items-start">
        <div className="w-20 sm:w-24 shrink-0 -rotate-2"><BookCover className="w-full h-auto rounded-lg" /></div>
        <div className="space-y-1 min-w-0">
          <p className="font-display text-sm font-bold text-charcoal uppercase tracking-wide">{BOOK_TITLE}, Premium Edition</p>
          {purchasable
            ? <p className="font-body text-sm text-charcoal/70">Printed copy, posted to your door or a Courier Guy locker.</p>
            : owned && <p className="font-body text-sm text-charcoal/70">Printable PDF.</p>}
          {owned && <p className="font-body text-xs font-medium text-primary">Your family owns the printable PDF</p>}
        </div>
      </div>

      {owned && (
        <Button variant="ghost" onClick={() => void download()} disabled={downloading}
          className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest disabled:opacity-50">
          <Download className="w-4 h-4 mr-2" />{downloading ? "Preparing download..." : "Download the PDF"}
        </Button>
      )}

      {parcels.length > 0 && (
        <ul className="space-y-2">
          {parcels.map((p) => (
            <li key={p.id} className="rounded-xl border border-primary/15 bg-card px-4 py-3 font-body text-sm text-charcoal/80">
              <span className="font-medium text-charcoal">Printed book: </span>
              {BOOK_PARCEL_STATUS[p.status] ?? p.status}
              {p.status === "in_transit" && p.waybill ? <span className="block text-xs text-charcoal/60">{p.courier}, tracking number {p.waybill}</span> : null}
            </li>
          ))}
        </ul>
      )}

      {purchasable && (
        notForSale ? unavailable("Not available right now")
        : soldOut ? (
          <div className="space-y-2">
            <p className="font-body text-sm text-charcoal/80 rounded-xl bg-muted px-4 py-3">{BOOK_SOLD_OUT}</p>
            {unavailable("Sold out")}
          </div>
        ) : !lock.unlocked ? (
          <Button variant="ghost" onClick={() => lock.unlock("Enter your parent PIN to see the book price.")}
            className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest">
            Unlock as a parent
          </Button>
        ) : price === null ? unavailable("Not available right now")
        : checkoutOff || !paymentsReady ? unavailable("Secure checkout is not available right now") : (
          <div className="space-y-4">
            <DeliveryFields idPrefix="book" method={method} onMethod={setMethod} values={fields} onChange={setFields} />
            {fee === null && <p className="font-body text-sm text-charcoal/70">Delivery to this option is not available yet.</p>}

            <div className="rounded-2xl border border-primary/15 bg-card p-4 space-y-2">
              <p className="font-display text-sm font-bold text-charcoal uppercase tracking-wide">Order summary</p>
              <div className="flex justify-between gap-3 font-body text-sm text-charcoal/80">
                <span>{BOOK_TITLE}, Premium Edition (printed copy)</span><span className="shrink-0">{formatRand(price)}</span>
              </div>
              <div className="flex justify-between gap-3 font-body text-sm text-charcoal/80">
                <span>{method === "locker" ? "Delivery to a Courier Guy locker" : "Door delivery"}</span>
                <span className="shrink-0">{fee === null ? "-" : formatDeliveryFee(fee)}</span>
              </div>
              <div className="flex justify-between gap-3 border-t border-primary/15 pt-2 font-display font-bold text-charcoal">
                <span className="uppercase tracking-wide">Total</span><span>{formatRand(total)}</span>
              </div>
              <p className="font-body text-xs text-charcoal/60">One printed copy per order. It is posted to you and we email the tracking details when it is sent.</p>
            </div>

            <label className="flex items-start gap-3 cursor-pointer">
              <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
              <span className="font-body text-sm text-charcoal/80 leading-relaxed">I am the parent or guardian and agree to the purchase and to my delivery details being used to send the book</span>
            </label>
            <p className="font-body text-xs text-charcoal/60">
              <a href="/pricing-and-delivery" target="_blank" rel="noopener" className="text-primary hover:underline">Prices, delivery and refunds</a>
            </p>
            <Button variant="ghost" onClick={() => void buy()} disabled={!canPay}
              className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest disabled:opacity-50">
              <Lock className="w-4 h-4 mr-2" />{busy ? "Opening secure checkout..." : `Buy the printed book ${formatRand(total)}`}
            </Button>
          </div>
        )
      )}

      {error && <p className="text-sm font-body text-destructive bg-destructive/10 rounded-lg px-4 py-2">{error}</p>}

      {SHOW_BOOK_STORE_LINKS && (
      <div className="space-y-2 border-t border-primary/15 pt-3">
        <p className="font-body text-sm text-charcoal/70">Prefer an ebook? Buy it from a store:</p>
        <div className="flex flex-wrap gap-2">
          {BOOK_STORES.map((s) => (
            <a key={s.name} href={s.url} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-10 rounded-lg bg-primary/10 border border-primary/20 text-xs font-display uppercase tracking-wide text-charcoal/70 hover:text-charcoal hover:border-primary/40 transition-colors">
              {s.name}<ExternalLink className="w-3 h-3" />
            </a>
          ))}
        </div>
      </div>
      )}
    </div>
  );
}
