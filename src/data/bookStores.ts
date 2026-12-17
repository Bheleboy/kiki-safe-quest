import amazonLogo from "@/assets/book-stores/amazon-available-badge.png.asset.json";
import appleBooksLogo from "@/assets/book-stores/apple-books-badge.svg.asset.json";
import koboLogo from "@/assets/book-stores/RakutenKobo_horizontal_knockout_RGB.png.asset.json";
import everandLogo from "@/assets/book-stores/everand-logo.png.asset.json";
import tolinoLogo from "@/assets/book-stores/tolino-logo.png.asset.json";
import smashwordsLogo from "@/assets/book-stores/smashwords-logo.png.asset.json";
import vivlioLogo from "@/assets/book-stores/vivlio-logo.png.asset.json";
import bookshopLogo from "@/assets/book-stores/bookshop-logo.png.asset.json";

/** One switch for the owner-approved ebook store buttons. */
export const SHOW_BOOK_STORE_LINKS = true;

/** Ebook destinations only. The on-site printed copy offer is separate. */
export const BOOK_STORES = [
  { name: "Amazon KDP", url: "https://www.amazon.com/dp/B0FBX2XS3H", logo: amazonLogo.url },
  { name: "Apple Books", url: "https://books.apple.com/us/book/kikis-armour-of-god/id6745028928?at=1010l9S2&mt=11&uo=4", logo: appleBooksLogo.url },
  { name: "Kobo", url: "https://www.kobo.com/za/en/ebook/kiki-s-armour-of-god?sId=68e772de-1084-4eef-8387-995a69114127&ssId=puKYBWY_zObdDPnAAmESx", logo: koboLogo.url },
  { name: "Everand", url: "https://www.everand.com/book/853556547/Kiki-s-Armour-Of-God", logo: everandLogo.url },
  { name: "tolino", url: "https://www.thalia.de/shop/home/artikeldetails/A1075112997", logo: tolinoLogo.url },
  { name: "Smashwords", url: "https://www.smashwords.com/books/view/1756091", logo: smashwordsLogo.url },
  { name: "Vivlio", url: "https://shop.vivlio.com/product/9798231930746_9798231930746_10020/kikis-armour-of-god", logo: vivlioLogo.url },
  { name: "Bookshop.org", url: "https://bookshop.org/p/books/kiki-s-armour-of-god-nonala-tose-dagada/8fbd2c365e1193f3?ean=9798231930746", logo: bookshopLogo.url },
];

/** Book cover: WebP for modern browsers, JPEG as the fallback and for social previews. */
export const BOOK_COVER = "/images/kiki-armour-of-god-cover.jpg";
export const BOOK_COVER_WEBP = "/images/kiki-armour-of-god-cover.webp";
export const BOOK_TITLE = "Kiki's Armour of God";
