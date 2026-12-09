/** Warrior Pass display helpers. Prices always come from the server. */

export function formatRand(cents: number): string {
  const r = cents / 100;
  return `R${Number.isInteger(r) ? r : r.toFixed(2)}`;
}

/** Shown instead of a R0 delivery fee. */
export const FREE_DELIVERY = "Free delivery";

/** A delivery fee for display: "Free delivery" when it costs nothing, never "R0". */
export function formatDeliveryFee(cents: number): string {
  return cents === 0 ? FREE_DELIVERY : formatRand(cents);
}

/** True when both delivery options are set and cost nothing. */
export function deliveryIsFree(p: { delivery_locker_cents?: number | null; delivery_door_cents?: number | null } | null | undefined): boolean {
  return p?.delivery_locker_cents === 0 && p?.delivery_door_cents === 0;
}

const RETURN_KEY = "kw_pass_return";

/** Remembers where to send the parent after checkout (only in-app course or parent pages). */
export function savePassReturnPath(path: string) {
  try { sessionStorage.setItem(RETURN_KEY, path); } catch { /* ignore */ }
}

export function readPassReturnPath(): string {
  try {
    const p = sessionStorage.getItem(RETURN_KEY) || "";
    if (/^\/(course|parent|family)(\?[A-Za-z0-9=&_%-]*)?$/.test(p)) return p;
  } catch { /* ignore */ }
  return "/family";
}

const FIELD_MESSAGES: Record<string, string> = {
  method: "Choose door delivery or a Courier Guy locker.",
  recipient_name: "Please enter the name of the person receiving the parcel.",
  phone: "Please enter a valid phone number.",
  locker_code: "Please enter the Courier Guy locker code.",
  address_line1: "Please enter the street address.",
  city: "Please enter the city or town.",
  province: "Please choose a province.",
  postal_code: "Please enter a 4-digit postal code.",
};

export const KITS_SOLD_OUT = "Armour Kits are sold out for now. Lessons are still available.";

export const BOOK_SOLD_OUT = "The printed book is sold out for now.";

/** Printed book delivery line on the buy card when both delivery options cost nothing. */
export const BOOK_FREE_DELIVERY_COPY = "Free delivery to your door or a Courier Guy locker.";
/** Same line when delivery has a fee, or before the fees have loaded. */
export const BOOK_DELIVERY_COPY = "Posted to your door or a Courier Guy locker.";
/**
 * OWNER TO CONFIRM: how long the printed book takes to ship, for example
 * "Ships within 3 working days." Left empty until confirmed, so no timing is promised on the site.
 */
export const BOOK_SHIP_TIME_COPY = "";

/** What a parent sees for a printed book parcel. */
export const BOOK_PARCEL_STATUS: Record<string, string> = {
  draft: "Getting ready to post",
  in_transit: "Sent",
  delivered: "Delivered",
};

/** Parent-facing description of the kit. Never shown to children. */
export const KIT_PARENT_COPY = "The Armour Kit: a real Armour of God coin and wristband, posted to your door or a Courier Guy locker when your child finishes the course.";

/** The only kit line a child may see, with no price. */
export const KIT_CHILD_COPY = "Finish your missions to earn your real Armour Kit. Ask a grown-up.";

const ERROR_MESSAGES: Record<string, string> = {
  already_has_pass: "Your family already has the Warrior Pass.",
  pass_required: "Armour Kits are for families with the Warrior Pass.",
  kits_sold_out: KITS_SOLD_OUT,
  delivery_required: "Choose door delivery or a Courier Guy locker.",
  delivery_unavailable: "Delivery to this option is not available yet.",
  book_sold_out: BOOK_SOLD_OUT,
  invalid_kind: "Please refresh the page and try again.",
  invalid_child: "Please choose children from your family.",
  kit_exists: "One of these children already has an Armour Kit.",
  duplicate_child: "Each child can only get one Armour Kit.",
  empty_order: "Choose at least one Armour Kit.",
  consent_required: "Please tick the box to confirm you agree.",
  too_many: "Too many attempts. Please wait a few minutes and try again.",
  not_available: "The Warrior Pass is not available yet.",
  book_not_available: "The book is not available right now.",
  already_has_book: "Your family already owns the book.",
  not_owned: "This download is only for families who bought the PDF.",
};

export function checkoutErrorMessage(data: { error?: string; field?: string; message?: string } | undefined): string {
  if (data?.error === "invalid_delivery" && data.field && FIELD_MESSAGES[data.field]) return FIELD_MESSAGES[data.field];
  if (data?.error && ERROR_MESSAGES[data.error]) return ERROR_MESSAGES[data.error];
  return data?.message || "Something went wrong. Please try again.";
}

export const KIT_STATUS: Record<string, string> = {
  locked: "Locked until the course is finished",
  earned: "Earned",
  address_needed: "We need your delivery details",
  ready_to_ship: "Getting ready to ship",
  shipped: "Shipped",
  delivered: "Delivered",
};

/** Kit statuses that mean the child has earned it (shown to the child as "on its way"). */
export const KIT_EARNED_STATUSES = ["earned", "address_needed", "ready_to_ship", "shipped", "delivered"];

export const PROVINCES = [
  "Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo",
  "Mpumalanga", "Northern Cape", "North West", "Western Cape",
];
