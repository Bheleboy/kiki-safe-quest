import { describe, expect, it } from "vitest";
import { BOOK_STORES, SHOW_BOOK_STORE_LINKS } from "./bookStores";

describe("Approved ebook stores", () => {
  it("enables the corrected store buttons", () => {
    expect(SHOW_BOOK_STORE_LINKS).toBe(true);
  });
  it.each([
    ["Apple Books", "https://books.apple.com/us/book/kikis-armour-of-god/id6745028928?at=1010l9S2&mt=11&uo=4"],
    ["Kobo", "https://www.kobo.com/za/en/ebook/kiki-s-armour-of-god?sId=68e772de-1084-4eef-8387-995a69114127&ssId=puKYBWY_zObdDPnAAmESx"],
    ["Everand", "https://www.everand.com/book/853556547/Kiki-s-Armour-Of-God"],
    ["tolino", "https://www.thalia.de/shop/home/artikeldetails/A1075112997"],
    ["Smashwords", "https://www.smashwords.com/books/view/1756091"],
    ["Vivlio", "https://shop.vivlio.com/product/9798231930746_9798231930746_10020/kikis-armour-of-god"],
    ["Bookshop.org", "https://bookshop.org/p/books/kiki-s-armour-of-god-nonala-tose-dagada/8fbd2c365e1193f3?ean=9798231930746"],
  ])("uses the exact direct store destination for %s", (name, url) => {
    expect(BOOK_STORES.find((s) => s.name === name)?.url).toBe(url);
  });
  it("keeps no Books2Read links in the store list", () => {
    expect(BOOK_STORES.some((s) => s.url.includes("books2read.com"))).toBe(false);
  });
  it("keeps Amazon KDP first with its agreed label and link", () => {
    expect(BOOK_STORES[0].name).toBe("Amazon KDP");
    expect(BOOK_STORES[0].url).toBe("https://www.amazon.com/dp/B0FBX2XS3H");
    expect(BOOK_STORES).toHaveLength(8);
  });
});
