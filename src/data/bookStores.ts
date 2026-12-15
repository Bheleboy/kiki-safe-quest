import koboLogo from "@/assets/book-stores/kobo-logo.png.asset.json";
import smashwordsLogo from "@/assets/book-stores/smashwords-logo.png.asset.json";

/** One switch for the owner-approved ebook store buttons. */
export const SHOW_BOOK_STORE_LINKS = true;

/** Ebook destinations only. The on-site printed copy offer is separate. */
export const BOOK_STORES = [
  { name: "Amazon", url: "https://www.amazon.com/dp/B0FBX2XS3H", logo: null },
  { name: "Apple Books", url: "https://books2read.com/u/baxMQ8?store=apple&format=EBOOK", logo: null },
  { name: "Kobo", url: "https://books2read.com/u/baxMQ8?store=kobo&format=EBOOK", logo: koboLogo.url },
  { name: "Scribd", url: "https://books2read.com/u/baxMQ8?store=scribd&format=EBOOK", logo: null },
  { name: "Thalia", url: "https://books2read.com/u/baxMQ8?store=thalia&format=EBOOK", logo: null },
  { name: "Smashwords", url: "https://books2read.com/u/baxMQ8?store=smashwords&format=EBOOK", logo: smashwordsLogo.url },
  { name: "Vivlio", url: "https://books2read.com/u/baxMQ8?store=vivlio&format=EBOOK", logo: null },
];

/** Book cover: WebP for modern browsers, JPEG as the fallback and for social previews. */
export const BOOK_COVER = "/images/kiki-armour-of-god-cover.jpg";
export const BOOK_COVER_WEBP = "/images/kiki-armour-of-god-cover.webp";
export const BOOK_TITLE = "Kiki's Armour of God";
