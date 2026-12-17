import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { SETTING_KEYS } from "@/hooks/useCourseAccess";

// The read rule on app_settings lets a signed-in parent see only these keys.
// Everything else (stock, the existing-family cutoff, the private book file name,
// the full price row) is admin only or reaches the browser through public_site_settings.
const sql = readFileSync(
  resolve(process.cwd(), "drizzle/migrations/0013_restrict_app_settings_reads_to_public_keys.sql"),
  "utf8",
);
const policy = sql.slice(sql.lastIndexOf("CREATE POLICY"));
const publicKeys = [...(policy.match(/key IN \(([^)]*)\)/)?.[1] ?? "").matchAll(/'([^']+)'/g)].map((m) => m[1]);

describe("app_settings read rule", () => {
  it("leaves exactly the keys the browser reads directly public to signed-in parents", () => {
    expect([...publicKeys].sort()).toEqual([...SETTING_KEYS, "receipt_business_name"].sort());
  });

  it("never opens internal keys to parents", () => {
    for (const key of ["prices", "kits_in_stock", "book_copies_in_stock", "pendant_sets_in_stock", "grandfather_before", "library_book_path"]) {
      expect(publicKeys).not.toContain(key);
    }
  });

  it("is for signed-in users only and lets admins read every row", () => {
    expect(policy).toMatch(/TO authenticated/);
    expect(policy).not.toMatch(/anon/);
    expect(policy).toMatch(/OR \(SELECT public\.is_admin\(\(SELECT auth\.uid\(\)\)\)\)/);
  });
});
