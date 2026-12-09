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

// Rule: emails come from a no-reply address, so the "Send us a message" button must always
// open a message to the support inbox, falling back to info@kikiwarrior.com when none is set.
describe("support button link in emails", () => {
  it("uses the support address from settings with a URL-encoded subject that includes the order number", async () => {
    const { supportMailto } = await import("../../supabase/functions/_shared/warrior-pass");
    expect(supportMailto("help@kikiwarrior.com", "Refund question, order KW-DBCBBF11"))
      .toBe("mailto:help@kikiwarrior.com?subject=Refund%20question%2C%20order%20KW-DBCBBF11");
  });

  it("falls back to info@kikiwarrior.com when the setting is empty or not an email address", async () => {
    const { supportMailto } = await import("../../supabase/functions/_shared/warrior-pass");
    for (const bad of [null, undefined, "", "not-an-email", "a@b.com?bcc=x@y.com"]) {
      expect(supportMailto(bad, "Hi")).toBe("mailto:info@kikiwarrior.com?subject=Hi");
    }
  });
});
