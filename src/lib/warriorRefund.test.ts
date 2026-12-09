import { describe, expect, it } from "vitest";
import { yocoRefundAccepted } from "../../supabase/functions/_shared/warrior-pass";

// Rule: a refund counts as accepted by Yoco when the reply is 2xx and the status is
// successful, succeeded, pending, processing or missing. Only a non-2xx reply or an
// explicit failed/declined status is a failure.
describe("yocoRefundAccepted", () => {
  it.each(["successful", "succeeded", "pending", "processing", "Succeeded"])("accepts a 2xx reply with status %s", (status) => {
    expect(yocoRefundAccepted(true, status)).toBe(true);
  });

  it("accepts a 2xx reply with no status", () => {
    expect(yocoRefundAccepted(true, undefined)).toBe(true);
    expect(yocoRefundAccepted(true, null)).toBe(true);
  });

  it.each(["failed", "declined", "cancelled", "something_new"])("rejects a 2xx reply with status %s", (status) => {
    expect(yocoRefundAccepted(true, status)).toBe(false);
  });

  it("rejects any non-2xx reply, whatever the status says", () => {
    expect(yocoRefundAccepted(false, "succeeded")).toBe(false);
    expect(yocoRefundAccepted(false, undefined)).toBe(false);
  });
});
