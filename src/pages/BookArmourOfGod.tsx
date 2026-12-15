import { Eyebrow, PublicPage } from "@/components/ui/editorial";
import { Link, useNavigate } from "react-router-dom";
import { ArrowLeft, BookOpen } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/hooks/useAuth";
import SEO from "@/components/SEO";
import { SITE_URL } from "@/data/routes";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useState, useEffect } from "react";
import { EbookStoreButtons } from "@/components/book/EbookStoreButtons";
import { BookCover } from "@/components/book/BookCover";
import { BOOK_COVER, SHOW_BOOK_STORE_LINKS } from "@/data/bookStores";
import { BookDirectDownload, useBookDirectOption } from "@/components/book/BookDirectDownload";

const BOOK_ID = "armour-of-god";
const BOOK_TITLE = "Kiki's Armour of God";

const armourComponents = [
  { name: "Belt of Truth", description: "Standing firm in God's truth." },
  { name: "Breastplate of Righteousness", description: "Protecting the heart." },
  { name: "Shoes of Peace", description: "Walking in God's peace." },
  { name: "Shield of Faith", description: "Defending against doubt." },
  { name: "Helmet of Salvation", description: "Protecting the mind." },
  { name: "Sword of the Spirit", description: "Using the Word of God." },
];

export default function BookArmourOfGod() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [purchasedStores, setPurchasedStores] = useState<string[]>([]);
  const directPdf = useBookDirectOption();

  useEffect(() => {
    if (user) {
      supabase
        .from("book_purchases")
        .select("store_name")
        .eq("user_id", user.id)
        .eq("book_id", BOOK_ID)
        .then(({ data }) => {
          if (data) setPurchasedStores(data.map((d) => d.store_name));
        });
    }
  }, [user]);

  const handleBuyClick = async (storeName: string, storeUrl: string) => {
    if (!user) {
      toast({
        title: "Account required",
        description: "Please sign in or create an account to purchase this book.",
      });
      navigate("/auth", { state: { returnTo: "/books/armour-of-god" } });
      return;
    }

    // Save bookmark if not already saved for this store
    if (!purchasedStores.includes(storeName)) {
      await supabase.from("book_purchases").insert({
        user_id: user.id,
        book_id: BOOK_ID,
        book_title: BOOK_TITLE,
        store_name: storeName,
        store_url: storeUrl,
      });
      setPurchasedStores((prev) => [...prev, storeName]);
    }

    // The signed-in anchor opens the store immediately; bookmarking stays asynchronous.
  };

  const bookLd = [
    {
      "@context": "https://schema.org",
      "@type": "Book",
      name: "Kiki's Armour of God",
      author: { "@type": "Person", name: "Nonala Tose Dagada" },
      inLanguage: "en",
      audience: { "@type": "PeopleAudience", suggestedMinAge: 4, suggestedMaxAge: 12 },
      about: ["Armour of God", "Ephesians 6", "Christian faith for children"],
      description:
        "A Christian workbook for children aged 4-12 that teaches the Armour of God from Ephesians 6 through activities, prayers and Bible verses.",
      url: `${SITE_URL}/books/armour-of-god`,
      image: `${SITE_URL}${BOOK_COVER}`,
      // The printed copy sold on this site: a physical book, posted in South Africa.
      ...(directPdf.visible && directPdf.bookCents !== null ? {
        offers: {
          "@type": "Offer",
          url: `${SITE_URL}/books/armour-of-god`,
          price: (directPdf.bookCents / 100).toFixed(2),
          priceCurrency: "ZAR",
          itemCondition: "https://schema.org/NewCondition",
          availability: directPdf.soldOut ? "https://schema.org/OutOfStock" : "https://schema.org/InStock",
          eligibleRegion: { "@type": "Country", name: "ZA" },
          ...(directPdf.freeDelivery ? {
            shippingDetails: {
              "@type": "OfferShippingDetails",
              shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "ZAR" },
              shippingDestination: { "@type": "DefinedRegion", addressCountry: "ZA" },
            },
          } : {}),
        },
      } : {}),
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Kiki's Armour of God", item: `${SITE_URL}/books/armour-of-god` },
      ],
    },
  ];

  return (
    <PublicPage>
      <SEO
        title="Kiki's Armour of God | Christian Workbook for Kids Aged 4-12"
        description="Kiki's Armour of God by Nonala Tose Dagada: a Christian workbook for children aged 4-12 teaching the Belt of Truth, Shield of Faith and more from Ephesians 6, with activities, prayers and Bible verses."
        path="/books/armour-of-god"
        jsonLd={bookLd}
      />
      {/* Nav */}
      <div className="border-b border-primary/15 bg-peach">
        <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2 text-sm text-charcoal/70 hover:text-charcoal transition-colors">
            <ArrowLeft className="w-4 h-4" />
            <span className="font-display uppercase tracking-wide">Back to Home</span>
          </Link>
          {user && purchasedStores.length > 0 && (
            <Link
              to="/family"
              className="flex items-center gap-2 text-sm text-primary hover:text-primary/80 transition-colors"
            >
              <BookOpen className="w-4 h-4" />
              <span className="font-display uppercase tracking-wide text-xs">My Books</span>
            </Link>
          )}
        </div>
      </div>

      <div className="max-w-5xl mx-auto px-4 py-12">
        <div className="grid md:grid-cols-2 gap-12 items-start">
          {/* Book Image */}
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5 }}
            className="flex justify-center"
          >
            <div className="relative">
              <div className="editorial-book-cover w-72 md:w-80 rounded-2xl overflow-hidden shadow-none border border-primary/15">
                <BookCover alt="Kiki's Armour of God book cover" lazy={false} className="w-full h-auto object-cover" />
              </div>
              <div className="absolute -bottom-3 -right-3 w-20 h-20 rounded-full bg-primary flex items-center justify-center shadow-none">
                <span className="font-display text-primary-foreground text-xs text-center leading-tight uppercase font-bold">Ages<br />4–12</span>
              </div>
            </div>
          </motion.div>

          {/* Book Details */}
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            className="space-y-6"
          >
            <div>
              <p className="font-display text-xs text-primary uppercase tracking-widest mb-2">By Nonala Tose Dagada</p>
              <Eyebrow>Companion book</Eyebrow>
          <h1 className="font-display text-3xl md:text-4xl font-bold text-charcoal uppercase tracking-wide leading-tight">
                Kiki's Armour of God
              </h1>
              <p className="font-body text-charcoal/70 mt-3 leading-relaxed">
                A Christian workbook for children aged 4–12 that teaches biblical concepts like the Belt of Truth, Breastplate of Righteousness, and Shield of Faith. It uses activities, prayers, and Bible verses to help kids build mental health awareness and a stronger relationship with God.
              </p>
            </div>

            {/* Key Features */}
            <div className="card-kiki space-y-3">
              <h2 className="font-display text-sm font-bold text-charcoal uppercase tracking-wide">Key Features</h2>
              <ul className="space-y-2 font-body text-sm text-charcoal/70">
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                  <span><strong className="text-charcoal">Target Audience:</strong> Children aged 4–12.</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                  <span><strong className="text-charcoal">Focus:</strong> Empowering children to become "superheroes of faith."</span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="w-1.5 h-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                  <span><strong className="text-charcoal">Content:</strong> Combines fun, interactive activities with scriptural teaching based on Ephesians 6.</span>
                </li>
              </ul>
            </div>

            {/* Printed book from Kiki Warrior: a loading card while settings load, then the offer when payments are live or an admin previews */}
            <BookDirectDownload option={directPdf} />

            {/* Store links, only while SHOW_BOOK_STORE_LINKS is on */}
            {SHOW_BOOK_STORE_LINKS && (
            <div className="space-y-3">
              <h2 className="font-display text-sm font-bold text-charcoal uppercase tracking-wide">Ebook stores</h2>
              <EbookStoreButtons onSelect={(name, url) => { void handleBuyClick(name, url); }} />
            </div>
            )}
          </motion.div>
        </div>

        {/* Armour Components */}
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          className="mt-16 space-y-6"
        >
          <h2 className="font-display text-xl font-bold text-charcoal uppercase tracking-wide text-center">
            The Armor of God Components Covered
          </h2>
          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4 max-w-4xl mx-auto">
            {armourComponents.map((item, i) => (
              <motion.div
                key={item.name}
                initial={{ opacity: 0, y: 20 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true }}
                transition={{ delay: i * 0.08 }}
                className="card-kiki text-center p-5"
              >
                <h3 className="font-display text-sm font-bold text-primary uppercase tracking-wide mb-1">{item.name}</h3>
                <p className="font-body text-sm text-charcoal/70">{item.description}</p>
              </motion.div>
            ))}
          </div>

          <p className="font-body text-sm text-charcoal/70 text-center max-w-2xl mx-auto mt-8">
            This resource is designed to help kids apply these spiritual concepts to their daily lives through prayer and scripture.
          </p>
        </motion.div>
      </div>
    </PublicPage>
  );
}
