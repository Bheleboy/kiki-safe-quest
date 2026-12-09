import { useNavigate } from "react-router-dom";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/editorial";
import { useAuth } from "@/hooks/useAuth";
import { useCourseAccess } from "@/hooks/useCourseAccess";
import { usePublicSettings } from "@/hooks/usePublicSettings";
import { BOOK_DELIVERY_COPY, BOOK_FREE_DELIVERY_COPY, BOOK_SHIP_TIME_COPY, deliveryIsFree, formatRand } from "@/lib/warriorPass";
import { saveAuthReturn } from "@/lib/authReturn";

/** The printed book purchase on /parent opens its parent PIN prompt for this hash. */
export const FAMILY_LIBRARY_BUY_PATH = "/parent#family-library-buy";

export interface BookDirectOption {
  visible: boolean;
  bookCents: number | null;
  /** No printed copies left: the card says "Sold out" and the button is off. */
  soldOut?: boolean;
  /** Both delivery options cost nothing. */
  freeDelivery?: boolean;
  loading?: boolean;
}

/**
 * Whether the printed book offer shows on the public book page: only when the
 * Warrior Pass is live (public switch, readable signed out, or the signed-in access check)
 * or an admin is previewing, and the book has a price.
 */
export function useBookDirectOption(): BookDirectOption {
  const { user, profile } = useAuth();
  const access = useCourseAccess(user?.id, profile?.is_admin);
  const { settings, loaded } = usePublicSettings();

  const bookCents = settings?.prices?.book_cents;
  const live = settings?.paywall_enabled === true || access.paywallActive || access.isPreview;
  const visible = live && typeof bookCents === "number" && bookCents > 0;

  // Still reading the settings: the page shows the buy card in a loading state, never a placeholder.
  return {
    visible,
    bookCents: visible ? (bookCents as number) : null,
    soldOut: settings?.book_sold_out === true,
    freeDelivery: deliveryIsFree(settings?.prices),
    loading: !loaded && !visible,
  };
}

const HEADING = "Get the printed book from Kiki Warrior";
const BUY_LABEL = "Buy the printed book";

/**
 * Printed book offer. No purchase happens here: the button only leads to the parent area
 * family library, where the parent PIN is asked before any price or delivery form.
 */
export function BookDirectDownload({ option }: { option: BookDirectOption }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { visible, bookCents, loading, soldOut, freeDelivery } = option;
  if (loading) return <BookDirectLoading />;
  if (!visible || bookCents === null) return null;

  const go = () => (user
    ? navigate(FAMILY_LIBRARY_BUY_PATH)
    : (saveAuthReturn(FAMILY_LIBRARY_BUY_PATH), navigate("/auth", { state: { returnTo: FAMILY_LIBRARY_BUY_PATH } })));

  return (
    <div className="card-kiki space-y-3">
      <Eyebrow>From Kiki Warrior</Eyebrow>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-base font-bold text-charcoal uppercase tracking-wide">{HEADING}</h2>
        <p className="font-display text-2xl font-bold text-charcoal shrink-0">{formatRand(bookCents)}</p>
      </div>
      <p className="font-body text-sm text-charcoal/70 leading-relaxed">
        {freeDelivery ? BOOK_FREE_DELIVERY_COPY : BOOK_DELIVERY_COPY}{BOOK_SHIP_TIME_COPY ? ` ${BOOK_SHIP_TIME_COPY}` : ""}
      </p>
      {soldOut ? (
        <Button variant="ghost" disabled className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest disabled:opacity-60">
          Sold out
        </Button>
      ) : (
        <Button variant="ghost" onClick={go} className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest">
          <Lock className="w-4 h-4 mr-2" />{BUY_LABEL}
        </Button>
      )}
    </div>
  );
}

/** The buy card while the price is still loading: same frame, no price or delivery promise yet, button waiting. */
function BookDirectLoading() {
  return (
    <div className="card-kiki space-y-3" aria-busy="true">
      <Eyebrow>From Kiki Warrior</Eyebrow>
      <div className="flex items-start justify-between gap-3">
        <h2 className="font-display text-base font-bold text-charcoal uppercase tracking-wide">{HEADING}</h2>
        <span className="h-8 w-16 shrink-0 rounded-lg bg-charcoal/10 animate-pulse" aria-hidden="true" />
      </div>
      <p className="font-body text-sm text-charcoal/70 leading-relaxed">{BOOK_DELIVERY_COPY}</p>
      <Button variant="ghost" disabled className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest disabled:opacity-60">
        <Lock className="w-4 h-4 mr-2" />{BUY_LABEL}
      </Button>
    </div>
  );
}
