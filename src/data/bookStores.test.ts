import { describe, expect, it } from "vitest";
import { BOOK_STORES, SHOW_BOOK_STORE_LINKS } from "./bookStores";

describe("Approved ebook stores", () => {
  it("enables the corrected store buttons", () => {
    expect(SHOW_BOOK_STORE_LINKS).toBe(true);
  });
  it.each([
    ["Apple Books", "apple"], ["Kobo", "kobo"], ["Scribd", "scribd"],
    ["Thalia", "thalia"], ["Smashwords", "smashwords"], ["Vivlio", "vivlio"],
  ])("uses the exact EBOOK destination for %s", (name, store) => {
    expect(BOOK_STORES.find((s) => s.name === name)?.url).toBe(`https://books2read.com/u/baxMQ8?store=${store}&format=EBOOK`);
  });
  it("keeps Amazon alongside the six new stores with its original label and link", () => {
    expect(BOOK_STORES[0].name).toBe("Amazon");
    expect(BOOK_STORES[0].url).toBe("https://www.amazon.com/dp/B0FBX2XS3H");
    expect(BOOK_STORES).toHaveLength(7);
  });
});
