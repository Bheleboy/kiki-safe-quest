import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/editorial";
import { ShieldIcon } from "@/components/course/CourseIcons";
import { useAuth } from "@/hooks/useAuth";
import { supabase } from "@/integrations/supabase/client";
import { notifyCourseAccessChanged } from "@/hooks/useCourseAccess";
import { readPassReturnPath } from "@/lib/warriorPass";

type Status = "checking" | "paid" | "stopped" | "slow" | "missing";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POLL_MS = 2000;
const MAX_MS = 60_000;

/**
 * Where Yoco sends the parent back. Never unlocks anything: it only reads the
 * parent's own order, which the payment webhook marks as paid.
 */
export default function PassReturn() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const orderId = params.get("order") ?? "";
  const state = params.get("state");
  const [status, setStatus] = useState<Status>("checking");
  const [kind, setKind] = useState<string | null>(null);
  const [withKits, setWithKits] = useState(false);
  const [printedBook, setPrintedBook] = useState(false);
  const [business, setBusiness] = useState("Boss Moves Media");
  const backPath = readPassReturnPath();

  useEffect(() => {
    if (!user) return;
    if (!UUID.test(orderId)) { setStatus("missing"); return; }
    let stopped = false;
    let timer: number | undefined;
    const started = Date.now();
    const check = async () => {
      if (stopped) return;
      const { data, error } = await supabase.from("orders").select("status, kind, extra_kit_child_ids, metadata").eq("id", orderId).maybeSingle();
      if (stopped) return;
      if (!error && !data) { setStatus("missing"); return; }
      const s = data?.status;
      if (data?.kind) setKind(data.kind);
      if (Array.isArray(data?.extra_kit_child_ids)) setWithKits(data.extra_kit_child_ids.length > 0);
      setPrintedBook((data?.metadata as { book_format?: unknown } | null)?.book_format === "print");
      if (s === "paid") { setStatus("paid"); notifyCourseAccessChanged(); return; }
      if (s === "failed" || s === "cancelled" || state === "cancelled" || state === "failed") { setStatus("stopped"); return; }
      if (Date.now() - started >= MAX_MS) { setStatus("slow"); return; }
      timer = window.setTimeout(check, POLL_MS);
    };
    void check();
    return () => { stopped = true; if (timer) window.clearTimeout(timer); };
  }, [user, orderId, state]);

  // Business name shown on order screens; the default stays if the setting cannot be read.
  useEffect(() => {
    if (!user) return;
    supabase.from("app_settings").select("value").eq("key", "receipt_business_name").maybeSingle()
      .then(({ data }) => { if (typeof data?.value === "string" && data.value.trim().length >= 2) setBusiness(data.value.trim().slice(0, 80)); });
  }, [user]);

  const content = {
    checking: { title: "Confirming your payment", text: "This usually takes a few seconds. Please keep this page open." },
    paid: kind === "book" && printedBook
      ? { title: "Printed book ordered", text: "Thank you. Your printed copy of Kiki's Armour of God, Premium Edition will be posted to the delivery details you gave us. We will email you the tracking details when it is sent. A receipt is on its way to your email." }
      : kind === "book"
      ? { title: "Family library unlocked", text: "Thank you. Kiki's Armour of God, Premium Edition is ready to download in the Family library on your parent dashboard. A receipt is on its way to your email." }
      : kind === "extra_kit"
        ? { title: "Armour Kit confirmed", text: "Thank you. Each Armour Kit is posted when that child finishes the course. A receipt is on its way to your email." }
        : { title: "Warrior Pass unlocked", text: `Thank you. Every lesson is now open for every child in your family.${withKits ? " Each Armour Kit is posted when that child finishes the course." : ""} A receipt is on its way to your email.` },
    stopped: { title: "Payment not completed", text: "No money was taken for this order. You can try again whenever you are ready." },
    slow: { title: "Still confirming", text: "We are still confirming your payment. You will get an email as soon as it is confirmed. Nothing has been lost." },
    missing: { title: "Order not found", text: "We could not find this order on your account. If you were charged, you will get an email as soon as the payment is confirmed." },
  }[status];

  return (
    <div className="editorial-page min-h-screen bg-cream bg-tech-grid flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md card-kiki text-center space-y-5">
        <div className="inline-flex items-center justify-center w-14 h-14 rounded-full bg-primary">
          <ShieldIcon size={28} className="stroke-primary-foreground" />
        </div>
        <div className="space-y-2">
          <Eyebrow>Warrior Pass</Eyebrow>
          <h1 className="font-display text-2xl md:text-3xl font-bold text-charcoal uppercase tracking-wide">{content.title}</h1>
          <p className="font-body text-charcoal/70 leading-relaxed">{content.text}</p>
          {status === "paid" && (
            <p className="font-body text-xs text-charcoal/60">Order KW-{orderId.slice(0, 8).toUpperCase()}. Sold by {business}.</p>
          )}
        </div>
        {status === "checking" ? (
          <div className="flex justify-center"><div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" /></div>
        ) : (
          <Button
            variant="ghost"
            onClick={() => navigate(backPath)}
            className="w-full touch-target btn-copper adventure-button py-3 text-sm uppercase tracking-widest"
          >
            {status === "stopped" ? "Try again" : backPath.startsWith("/parent") ? "Back to the parent dashboard" : "Back to the course"}
          </Button>
        )}
      </div>
    </div>
  );
}
