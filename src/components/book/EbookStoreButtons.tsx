import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BOOK_STORES } from "@/data/bookStores";
import { useAuth } from "@/hooks/useAuth";

function AmazonLogo() {
  return (
    <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current">
        <path d="M.045 18.02c.07-.116.36-.326.906-.546 1.457-.586 2.636-.907 3.536-.907.305 0 .57.042.795.126.224.084.42.21.585.378.166.168.3.378.404.63.104.252.156.546.156.882 0 .672-.18 1.326-.54 1.962s-.87 1.17-1.53 1.602c-.66.432-1.41.648-2.25.648-.42 0-.81-.084-1.17-.252-.36-.168-.54-.378-.54-.63 0-.084.03-.168.09-.252l.558-.84zm6.394-2.2c0-.672.156-1.284.468-1.836.312-.552.744-1.002 1.296-1.35.552-.348 1.164-.588 1.836-.72.672-.132 1.392-.198 2.16-.198h.78v-.42c0-.63-.144-1.092-.432-1.386-.288-.294-.756-.442-1.404-.442-.648 0-1.452.168-2.412.504l-.756-1.848c1.08-.504 2.304-.756 3.672-.756 1.32 0 2.298.33 2.934.99.636.66.954 1.614.954 2.862v4.284c0 .336.072.576.216.72.144.144.384.216.72.216v1.89c-.336.084-.612.138-.828.162-.216.024-.444.036-.684.036-.504 0-.876-.108-1.116-.324-.24-.216-.396-.504-.468-.864-.72.84-1.74 1.26-3.06 1.26-.864 0-1.578-.27-2.142-.81-.564-.54-.846-1.254-.846-2.142 0-.756.21-1.374.63-1.854.42-.48 1.014-.81 1.782-.99l2.898-.63v-.378c0-.378-.108-.666-.324-.864-.216-.198-.552-.297-1.008-.297-.456 0-.87.108-1.242.324-.372.216-.66.504-.864.864l-1.74-1.02zm5.76 1.26h-.42c-.624 0-1.14.132-1.548.396-.408.264-.612.648-.612 1.152 0 .384.12.684.36.9.24.216.564.324.972.324.552 0 1.02-.186 1.404-.558.384-.372.576-.834.576-1.386v-.828h-.732zm-8.502 6.462c1.596.924 3.33 1.386 5.202 1.386 1.296 0 2.544-.216 3.744-.648 1.2-.432 2.244-1.02 3.132-1.764.12-.096.24-.144.36-.144.168 0 .3.072.396.216.096.144.144.3.144.468 0 .168-.072.336-.216.504-.936.936-2.136 1.68-3.6 2.232-1.464.552-2.976.828-4.536.828-2.088 0-3.924-.456-5.508-1.368l.882-1.71z" />
      </svg>
  );
}

export function EbookStoreButtons({ onSelect }: { onSelect?: (name: string, url: string) => void }) {
  const { user } = useAuth();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {BOOK_STORES.map((store) => {
        const content = <>
          {store.name === "Amazon KDP" ? <><AmazonLogo /><span>{store.name}</span></> : store.logo ? <img src={store.logo} alt={store.name} className="h-6 w-24 object-contain" /> : <span>{store.name}</span>}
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