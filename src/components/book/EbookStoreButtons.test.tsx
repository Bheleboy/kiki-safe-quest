import { afterEach, describe, expect, it, vi } from "vitest";
import { mount, act } from "@/test/mount";
import { BOOK_STORES } from "@/data/bookStores";
import { EbookStoreButtons } from "./EbookStoreButtons";

const auth = vi.hoisted(() => ({ signedIn: false }));
vi.mock("@/hooks/useAuth", () => ({ useAuth: () => ({ user: auth.signedIn ? { id: "parent" } : null }) }));
let unmount: (() => void) | undefined;
afterEach(() => unmount?.());

describe("Ebook store sign-in gate", () => {
  it("provides no external anchors to signed-out visitors and invokes the existing sign-in handler", () => {
    auth.signedIn = false;
    const onSelect = vi.fn();
    const view = mount(<EbookStoreButtons onSelect={onSelect} />);
    unmount = view.unmount;
    expect(view.container.querySelectorAll("a")).toHaveLength(0);
    const button = view.container.querySelector<HTMLButtonElement>('button[aria-label="Apple Books"]');
    expect(button).not.toBeNull();
    act(() => button?.click());
    expect(onSelect).toHaveBeenCalledWith("Apple Books", "https://books.apple.com/us/book/kikis-armour-of-god/id6745028928?at=1010l9S2&mt=11&uo=4");
  });
  it("keeps Amazon KDP behind the same sign-in gate", () => {
    auth.signedIn = false;
    const onSelect = vi.fn();
    const view = mount(<EbookStoreButtons onSelect={onSelect} />);
    unmount = view.unmount;
    const button = view.container.querySelector<HTMLButtonElement>('button[aria-label="Amazon KDP"]');
    expect(button).not.toBeNull();
    act(() => button?.click());
    expect(onSelect).toHaveBeenCalledWith("Amazon KDP", "https://www.amazon.com/dp/B0FBX2XS3H");
    expect(view.container.querySelectorAll("a")).toHaveLength(0);
  });
  it("opens Amazon KDP and all seven approved destinations safely for signed-in parents", () => {
    auth.signedIn = true;
    const view = mount(<EbookStoreButtons />);
    unmount = view.unmount;
    expect(view.container.querySelectorAll("a")).toHaveLength(8);
    for (const store of BOOK_STORES) {
      const link = view.container.querySelector(`a[aria-label="${store.name}"]`);
      expect(link?.getAttribute("href")).toBe(store.url);
      expect(link?.getAttribute("target")).toBe("_blank");
      expect(link?.getAttribute("rel")).toBe("noopener noreferrer");
    }
  });
});
