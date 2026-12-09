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
import { checkoutErrorMessage, formatRand, savePassReturnPath } from "@/lib/warriorPass";

/**
 * Parent-only Family library. The direct PDF purchase is offered only when the paywall is on
 * or an admin is previewing; otherwise the card stays hidden unless the family owns the book.
 * A family that owns the book always gets the download. One purchase covers every child.
 * The price and Buy button only show after a fresh parent PIN (admins too).
 */
export function FamilyLibraryCard() {
  const { user, profile, session } = useAuth();
  const token = session?.access_token;
  const location = useLocation();
  const access = useCourseAccess(user?.id, profile?.is_admin);
  const lock = usePurchaseLock();
  const [owned, setOwned] = useState<boolean | undefined>(undefined);
  const [price, setPrice] = useState<number | null>(null);
  const [paymentsReady, setPaymentsReady] = useState(false);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [checkoutSoon, setCheckoutSoon] = useState(false);
  const [quoted, setQuoted] = useState(false);

  // Same rule as the book page: direct purchase only while payments are live or an admin previews.
  const purchasable = access.paywallActive || access.isPreview;
  // The quote came back without a book price: the book is not for sale at the moment.
  const notForSale = owned === false && quoted && price === null;

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    supabase.from("entitlements").select("id").eq("user_id", user.id).eq("kind", "book").is("revoked_at", null).maybeSingle()
      .then(({ data, error: e }) => { if (!cancelled) setOwned(!e && !!data); }, () => { if (!cancelled) setOwned(false); });
    return () => { cancelled = true; };
  }, [user]);

  useEffect(() => {
    if (!token || !purchasable || owned !== false) return;
    let cancelled = false;
    callFn("create-checkout", { action: "quote" }, token)
      .then((r) => {
        if (cancelled) return;
        setQuoted(true);
        if (!r.ok) return;
        setPrice(typeof r.data?.price?.book_cents === "number" ? r.data.price.book_cents : null);
        setPaymentsReady(r.data?.payments_configured === true);
        if (r.data?.has_book === true) setOwned(true);
      })
      .catch(() => { if (!cancelled) setQuoted(true); });
    return () => { cancelled = true; };
  }, [token, purchasable, owned]);

  useEffect(() => {
    if (user && (location.hash === "#family-library" || location.hash === "#family-library-buy")) {
      setTimeout(() => document.getElementById("family-library")?.scrollIntoView({ behavior: "smooth", block: "start" }), 300);
    }
  }, [user, location.hash]);

  // Arriving from the book page's "Buy and download": open the parent PIN prompt once.
  // The price and Buy button still only show after the PIN.
  const askedFromBookPage = useRef(false);
  useEffect(() => {
    if (!purchasable || notForSale || owned !== false || location.hash !== "#family-library-buy" || askedFromBookPage.current) return;
    askedFromBookPage.current = true;
    lock.unlock("Enter your parent PIN to see the book price.");
  }, [purchasable, notForSale, owned, location.hash, lock.unlock]);

  useEffect(() => { if (!lock.unlocked) { setConsent(false); setError(""); } }, [lock.unlocked]);

  if (!user || owned === undefined) return null;
  // Payments off and nothing to download: nothing to show.
  if (!owned && !purchasable) return null;

  async function download() {
    setError("");
    setBusy(true);
    try {
      const r = await callFn("library-link", {}, token);
      if (r.ok && typeof r.data?.url === "string") { window.location.assign(r.data.url); return; }
      setError(r.data?.error === "book_not_available"
        ? "The download is being prepared. Please try again a little later."
        : checkoutErrorMessage(r.data));
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function buy(freshPin?: string) {
    setError("");
    const pin = freshPin ?? lock.pin;
    if (!pin) return;
    setBusy(true);
    try {
      const r = await callFn("create-checkout", { action: "checkout", kind: "book", pin, consent: true }, token);
      if (r.ok && typeof r.data?.redirectUrl === "string") {
        savePassReturnPath(`/parent${location.search}`);
        window.location.assign(r.data.redirectUrl);
        return;
      }
      setBusy(false);
      if (r.status === 503 && r.data?.error === "payments_not_configured") { setCheckoutSoon(true); return; }
      if (r.data?.error === "book_not_available") { setPrice(null); return; }
      if (r.data?.error === "already_has_book") { setOwned(true); return; }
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
          <p className="font-body text-sm text-charcoal/70">Printable PDF. One purchase covers every child in your family.</p>
          {owned && <p className="font-body text-xs font-medium text-primary">Your family owns this book</p>}
        </div>
      </div>

      {owned ? (
        <Button variant="ghost" onClick={() => void download()} disabled={busy}
          className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest disabled:opacity-50">
          <Download className="w-4 h-4 mr-2" />{busy ? "Preparing download..." : "Download"}
        </Button>
      ) : notForSale ? unavailable("Not available right now") : !lock.unlocked ? (
        <Button variant="ghost" onClick={() => lock.unlock("Enter your parent PIN to see the book price.")}
          className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest">
          Unlock as a parent
        </Button>
      ) : price === null ? unavailable("Not available right now") : checkoutSoon || !paymentsReady ? unavailable("Secure checkout is not available right now") : (
        <div className="space-y-3">
          <label className="flex items-start gap-3 cursor-pointer">
            <Checkbox checked={consent} onCheckedChange={(v) => setConsent(v === true)} className="mt-0.5" />
            <span className="font-body text-sm text-charcoal/80 leading-relaxed">I am the parent or guardian and agree to the purchase</span>
          </label>
          <Button variant="ghost" onClick={() => void buy()} disabled={busy || !consent}
            className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest disabled:opacity-50">
            <Lock className="w-4 h-4 mr-2" />{busy ? "Opening secure checkout..." : `Buy for ${formatRand(price)}`}
          </Button>
        </div>
      )}

      {error && <p className="text-sm font-body text-destructive bg-destructive/10 rounded-lg px-4 py-2">{error}</p>}

      {SHOW_BOOK_STORE_LINKS && (
      <div className="space-y-2 border-t border-primary/15 pt-3">
        <p className="font-body text-sm text-charcoal/70">Prefer a printed copy or ebook? Buy it from a store:</p>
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
