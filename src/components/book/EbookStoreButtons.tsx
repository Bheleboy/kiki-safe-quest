import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BOOK_STORES } from "@/data/bookStores";
import { useAuth } from "@/hooks/useAuth";

export function EbookStoreButtons({ onSelect }: { onSelect?: (name: string, url: string) => void }) {
  const { user } = useAuth();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {BOOK_STORES.map((store) => {
        const isAmazon = store.name === "Amazon KDP";
        // Apple requires a badge at least 100px high with 25px clear space; do not shrink it.
        const isAppleBooks = store.name === "Apple Books";
        const isKobo = store.name === "Kobo";
        // tolino and Smashwords artwork needs a white background behind it.
        const isTolino = store.name === "tolino" || store.name === "Smashwords";
        const content = store.logo ? (
          <img
            src={store.logo}
            alt=""
            className={isAppleBooks
              ? "h-[100px] w-auto shrink-0"
              : isAmazon
                ? "h-5 sm:h-6 w-auto object-contain"
                : "h-5 sm:h-6 w-auto max-w-full object-contain"}
          />
        ) : (
          <>
            <span>{store.name}</span>
            <ExternalLink aria-hidden className="w-4 h-4 shrink-0" />
          </>
        );
        const className = `w-full min-h-12 h-auto rounded-full border ${isAppleBooks ? "p-[25px]" : "px-4 py-3"} font-display text-sm flex items-center justify-center gap-3 ${isKobo ? "border-charcoal bg-charcoal text-white hover:border-charcoal hover:bg-charcoal/90" : isTolino ? "border-primary/30 bg-white text-charcoal hover:bg-white hover:border-primary/60" : "border-primary/30 bg-transparent text-charcoal hover:bg-primary/10 hover:border-primary/60"}`;
        return user ? (
          <Button key={store.name} asChild variant="outline" className={className}>
            <a href={store.url} target="_blank" rel="noopener noreferrer" aria-label={store.name}
              onClick={() => onSelect?.(store.name, store.url)}>{content}</a>
          </Button>
        ) : (
          <Button key={store.name} variant="outline" className={className} aria-label={store.name}
            onClick={() => onSelect?.(store.name, store.url)}>{content}</Button>
        );
      })}
    </div>
  );
}
