import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BOOK_STORES } from "@/data/bookStores";
import { useAuth } from "@/hooks/useAuth";

export function EbookStoreButtons({ onSelect }: { onSelect?: (name: string, url: string) => void }) {
  const { user } = useAuth();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {BOOK_STORES.map((store) => {
        const content = <>
          {store.logo ? <img src={store.logo} alt={store.name} className="h-6 w-24 object-contain" /> : <span>{store.name}</span>}
          <ExternalLink aria-hidden className="w-4 h-4 shrink-0" />
        </>;
        const className = "w-full min-h-12 h-auto rounded-full border border-primary/30 bg-transparent px-4 py-3 text-charcoal font-display text-sm hover:bg-primary/10 hover:border-primary/60 flex items-center justify-center gap-3";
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