import { describe, expect, it } from "vitest";
import {
  bookFulfilment, chargeableLines, computeCheckout, hasBookStock, lineAmountLabel, lineLabel, parseDelivery, parsePrices, parseStock,
  type CheckoutContext,
} from "../../supabase/functions/_shared/warrior-pass";
import { bookParcelRows, parcelNeedsRefundCheck, pendingShipmentsCsv, validateSettings, type BookShipmentInput } from "../../supabase/functions/_shared/warrior-admin";
import { parsePublicSettings } from "./maintenance";

// Owner rules (9 Dec 2026): the R125 book is a printed copy, posted free, 50 copies in stock,
// one copy per order, repeat orders allowed, no PDF for new purchases.
const LIVE = parsePrices({
  family_pass_cents: 19900, launch_family_pass_cents: 14900, launch_limit: 100, kit_cents: 9900,
  book_cents: 12500, delivery_locker_cents: 0, delivery_door_cents: 0, currency: "ZAR",
})!;
const ctx = (over: Partial<CheckoutContext> = {}): CheckoutContext => ({
  prices: LIVE, paidFamilyPassCount: 0, hasActivePass: false, ownedChildIds: [], childrenWithKits: [], bookCopiesInStock: 50, ...over,
});
const book = (deliveryMethod?: "door" | "locker" | null) => computeCheckout({ kind: "book", extraKitChildIds: [], deliveryMethod }, ctx());

describe("printed book checkout", () => {
  it("needs delivery details: a delivery method and a valid address or locker", () => {
    expect(book()).toEqual({ ok: false, error: "delivery_required" });
    expect(book(null)).toEqual({ ok: false, error: "delivery_required" });
    expect(parseDelivery(undefined)).toEqual({ ok: false, field: "delivery" });
    expect(parseDelivery({ method: "door", recipient_name: "Thandi M", phone: "0821234567" })).toEqual({ ok: false, field: "address_line1" });
    expect(parseDelivery({ method: "locker", recipient_name: "Thandi M", phone: "0821234567", locker_code: "CG123" }).ok).toBe(true);
  });

  it("totals R125 with Free delivery, for door and for locker", () => {
    for (const method of ["door", "locker"] as const) {
      const r = book(method);
      if (!r.ok) throw new Error("expected ok");
      expect(r.amount_cents).toBe(12500);
      expect(r.delivery_method).toBe(method);
      expect(r.delivery_cents).toBe(0);
      const delivery = r.lines.find((l) => l.type === "delivery")!;
      expect(lineAmountLabel(delivery)).toBe("Free delivery");
      // The payment provider is only asked for the book itself.
      expect(chargeableLines(r.lines)).toEqual([{ type: "book", child_id: null, amount_cents: 12500, format: "print" }]);
    }
  });

  it("is sold out at 0 stock and sells at 1 or when stock is not tracked", () => {
    expect(computeCheckout({ kind: "book", extraKitChildIds: [], deliveryMethod: "door" }, ctx({ bookCopiesInStock: 0 })))
      .toEqual({ ok: false, error: "book_sold_out" });
    expect(computeCheckout({ kind: "book", extraKitChildIds: [], deliveryMethod: "door" }, ctx({ bookCopiesInStock: 1 })).ok).toBe(true);
    expect(computeCheckout({ kind: "book", extraKitChildIds: [], deliveryMethod: "door" }, ctx({ bookCopiesInStock: null })).ok).toBe(true);
    expect(hasBookStock(parseStock(0))).toBe(false);
    expect(hasBookStock(parseStock(50))).toBe(true);
  });

  it("is one copy per order and can be ordered again by the same family", () => {
    const r = computeCheckout({ kind: "book", extraKitChildIds: [], deliveryMethod: "door" }, ctx({ hasBook: true }));
    expect(r.ok && r.lines.filter((l) => l.type === "book")).toHaveLength(1);
  });

  it("is described as a printed copy, never a PDF", () => {
    expect(lineLabel({ type: "book", format: "print" })).toBe("Kiki's Armour of God, Premium Edition (printed copy)");
    expect(lineLabel({ type: "book" })).toContain("PDF"); // older PDF orders keep their label
  });
});

describe("printed book fulfilment", () => {
  it("creates a shipment, takes one copy off stock and grants no PDF entitlement", () => {
    expect(bookFulfilment({ kind: "book", metadata: { book_format: "print" } }))
      .toEqual({ shipment: true, pdfEntitlement: false, copiesOffStock: 1 });
  });

  it("leaves older PDF orders and other orders as they were", () => {
    expect(bookFulfilment({ kind: "book", metadata: {} })).toEqual({ shipment: false, pdfEntitlement: true, copiesOffStock: 0 });
    expect(bookFulfilment({ kind: "family_pass", metadata: { book_format: "print" } })).toEqual({ shipment: false, pdfEntitlement: false, copiesOffStock: 0 });
  });
});

const shipment = (over: Partial<BookShipmentInput> = {}): BookShipmentInput => ({
  id: "b1", order_id: "dbcbbf11-164c-408f-8c84-fbb3c07de861", user_id: "u1", status: "draft",
  recipient_name: "Thandi M", phone: "0821234567", delivery_method: "door", locker_code: null,
  address_line1: "12 Acacia Road", address_line2: null, suburb: "Parkhurst", city: "Johannesburg", province: "Gauteng", postal_code: "2193",
  courier: null, waybill: null, tracking_url: null, shipped_at: null, delivered_at: null, created_at: "2026-12-09T10:00:00Z", ...over,
});
const people = new Map([["u1", { first_name: "Thandi", email: "thandi@example.com" }]]);

describe("printed book parcels in admin Rewards", () => {
  it("lists each paid book as its own parcel line with the book label and order number", () => {
    const [row] = bookParcelRows([shipment()], people, new Map([[shipment().order_id, "paid"]]));
    expect(row.child_name).toBe("Printed book: Kiki's Armour of God");
    expect(row.order_reference).toBe("KW-DBCBBF11");
    expect(row.delivery_point).toBe("12 Acacia Road, Parkhurst, Johannesburg, 2193");
    expect(parcelNeedsRefundCheck(row)).toBe(false);
    expect(pendingShipmentsCsv([row])).toContain("Printed book: Kiki's Armour of God");
  });

  it("flags the parcel when its order was refunded, until it is delivered", () => {
    const refunded = new Map([[shipment().order_id, "refunded"]]);
    expect(parcelNeedsRefundCheck(bookParcelRows([shipment()], people, refunded)[0])).toBe(true);
    expect(parcelNeedsRefundCheck(bookParcelRows([shipment({ status: "in_transit" })], people, refunded)[0])).toBe(true);
    expect(parcelNeedsRefundCheck(bookParcelRows([shipment({ status: "delivered" })], people, refunded)[0])).toBe(false);
  });
});

describe("printed book stock setting", () => {
  const settings = {
    gate_lessons: { young: "young-m1-l5", teen: "teen-m1-l5" }, always_free_lessons: [],
    prices: { family_pass_cents: 19900, launch_family_pass_cents: 14900, launch_limit: 100, kit_cents: 9900, book_cents: 12500, currency: "ZAR" },
    library_book_path: null,
  };

  it("is only saved when the admin changed it, and must be a whole number of 0 or more", () => {
    const untouched = validateSettings(settings);
    expect(untouched.ok && "book_copies_in_stock" in untouched.value).toBe(false);
    const set = validateSettings({ ...settings, book_copies_in_stock: 50 });
    expect(set.ok && set.value.book_copies_in_stock).toBe(50);
    expect(validateSettings({ ...settings, book_copies_in_stock: -1 })).toMatchObject({ ok: false, field: "book_copies_in_stock" });
    expect(validateSettings({ ...settings, book_copies_in_stock: 1.5 })).toMatchObject({ ok: false, field: "book_copies_in_stock" });
  });

  it("reaches the public site only as sold out yes or no", () => {
    expect(parsePublicSettings({ book_sold_out: true })?.book_sold_out).toBe(true);
    expect(parsePublicSettings({ book_sold_out: false })?.book_sold_out).toBe(false);
    expect(parsePublicSettings({})?.book_sold_out).toBe(false);
  });
});
