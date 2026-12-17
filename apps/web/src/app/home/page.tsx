"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, CalendarDays, Clock3, Sparkles, UsersRound, Utensils } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Pill } from "@/components/ui";
import { EmptyState, ErrorState, LoadingCards, MetricCard, PageHeader } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatCampusTime, formatPaise } from "@/lib/format";

interface HomeData {
  campusName: string;
  hostel: { id: string; name: string; gateCurfewTime: string | null; dropPointLabel: string };
  mealType: string;
  forecast: { pointEstimate: number; lower80: number; upper80: number; confidence: number; slotStart: string; factors: unknown };
  messMenu: { id: string; mealType: string; items: string[]; status: string; rating: number | null; voteCount: number }[];
  events: { id: string; type: string; title: string; startsAt: string; expectedParticipants: number }[];
  openCarts: { id: string; status: string; closesAt: string | null; restaurant: { name: string }; participants: { id: string; name: string }[]; fees: { participants: { savedPaise: number }[] } }[];
}

function Countdown({ closesAt }: { closesAt: string | null }) {
  const [remaining, setRemaining] = useState("—");
  useEffect(() => {
    if (!closesAt) return;
    const update = (): void => {
      const seconds = Math.max(0, Math.ceil((new Date(closesAt).getTime() - Date.now()) / 1000));
      setRemaining(`${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`);
    };
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, [closesAt]);
  return <span aria-live="off" className="font-mono text-xs font-bold text-brand-orange">{remaining} left</span>;
}

function HomeContent() {
  const [data, setData] = useState<HomeData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => {
    setLoading(true); setError("");
    apiFetch<HomeData>("/api/v1/home").then(setData).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Check your connection and try again")).finally(() => setLoading(false));
  }, []);
  useEffect(() => { load(); }, [load]);

  if (loading && !data) return <div className="space-y-6"><div className="h-36 animate-pulse rounded-3xl bg-stone-100 dark:bg-slate-800" /><LoadingCards /></div>;
  if (error && !data) return <ErrorState message={error} retry={load} />;
  if (!data) return null;
  const factors = Array.isArray(data.forecast.factors) ? data.forecast.factors.flatMap((factor) => typeof factor === "object" && factor !== null && "explanation" in factor && typeof factor.explanation === "string" ? [factor.explanation] : []).slice(0, 3) : [];
  const currentMenu = data.messMenu.find((menu) => menu.mealType === data.mealType) ?? data.messMenu.find((menu) => menu.mealType === "DINNER");

  return <div>
    <PageHeader eyebrow={`${data.campusName} · ${data.hostel.name}`} title="Your hostel pulse" description={`${data.hostel.dropPointLabel}${data.hostel.gateCurfewTime ? ` · gate curfew ${data.hostel.gateCurfewTime}` : ""}`} action={<Link href="/browse"><Button size="lg">Start a hostel cart<ArrowRight size={17} /></Button></Link>} />
    {error && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Showing your last loaded data. Updates are temporarily unavailable.</p>}
    <section className="grid gap-4 lg:grid-cols-[1.3fr_.7fr]">
      <Card className="overflow-hidden border-orange-100 bg-gradient-to-br from-[#fff4e9] via-white to-amber-50 p-6 sm:p-8 dark:border-orange-900 dark:from-orange-950/40 dark:via-slate-900 dark:to-slate-900">
        <div className="flex flex-wrap items-start justify-between gap-4"><div><Pill>{data.mealType.toLowerCase()} forecast</Pill><h2 className="mt-4 text-4xl font-black tracking-tight">{data.forecast.pointEstimate}<span className="ml-2 text-lg font-bold text-slate-500">expected orders</span></h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">80% range: {data.forecast.lower80}–{data.forecast.upper80} orders · {Math.round(data.forecast.confidence * 100)}% confidence</p></div><span className="grid h-14 w-14 place-items-center rounded-2xl bg-white text-brand-orange shadow-card dark:bg-slate-800"><Sparkles size={26} /></span></div>
        <div className="mt-6 grid gap-4 border-t border-orange-100 pt-5 sm:grid-cols-2 dark:border-slate-700"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Forecast slot</p><p className="mt-1 font-bold">{formatCampusTime(data.forecast.slotStart)}</p></div><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Why this spike?</p><ul className="mt-1 space-y-1 text-sm text-slate-700 dark:text-slate-200">{(factors.length ? factors : ["Your recent hostel ordering pattern"]).map((factor) => <li key={factor}>• {factor}</li>)}</ul></div></div>
      </Card>
      <Card className="flex flex-col justify-between"><div><div className="flex items-center gap-2 text-brand-orange"><Utensils size={18} /><p className="text-xs font-black uppercase tracking-wide">Mess vs. order</p></div><h2 className="mt-4 text-xl font-extrabold">{currentMenu ? `${data.mealType.toLowerCase()} at the mess` : "No menu posted for this meal"}</h2><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{currentMenu ? currentMenu.items.join(" · ") : "Add a menu signal or check the meals students have shared."}</p></div><div className="mt-6 flex items-center justify-between gap-4 border-t border-stone-100 pt-4 dark:border-slate-700"><span className="text-sm font-semibold">{currentMenu?.rating ? `${currentMenu.rating.toFixed(1)}★ from ${currentMenu.voteCount} ratings` : "No community rating yet"}</span><Link className="text-sm font-bold text-brand-orange" href="/mess-menu">Open menu hub <span aria-hidden="true">→</span></Link></div></Card>
    </section>
    <section className="mt-5 grid gap-4 sm:grid-cols-3"><MetricCard label="Open hostel carts" value={String(data.openCarts.length)} detail="One restaurant, one drop point" icon={<UsersRound size={18} />} /><MetricCard label="Next campus event" value={data.events[0] ? data.events[0].title : "No events soon"} detail={data.events[0] ? formatCampusTime(data.events[0].startsAt) : "Verified events appear here"} icon={<CalendarDays size={18} />} /><MetricCard label="Delivery model" value="Fewer rider trips" detail="Compatible carts can batch together" icon={<Clock3 size={18} />} /></section>
    <section className="mt-9"><div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-black uppercase tracking-[.16em] text-brand-orange">Live from your block</p><h2 className="mt-1 text-2xl font-black">Open hostel carts</h2></div><Link href="/browse" className="text-sm font-bold text-brand-orange">Browse restaurants →</Link></div>
      {data.openCarts.length === 0 ? <EmptyState title="Start the first cart for your block" description="Choose a campus restaurant and invite your hostel mates to add their meal within a shared 15-minute window." action={<Link href="/browse"><Button>Browse food<ArrowRight size={16} /></Button></Link>} /> : <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{data.openCarts.map((cart) => <Link key={cart.id} href={`/cart/${cart.id}`}><Card className="h-full transition hover:-translate-y-0.5 hover:border-orange-200"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{cart.participants.length} joined</p><h3 className="mt-1 text-lg font-extrabold">{cart.restaurant.name}</h3></div><Pill><Countdown closesAt={cart.closesAt} /></Pill></div><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{cart.participants.map((participant) => participant.name).join(", ")}</p><div className="mt-4 flex justify-between border-t border-stone-100 pt-3 text-sm dark:border-slate-700"><span className="text-slate-500">Estimated savings per person</span><b className="text-brand-green">{formatPaise(Math.max(0, ...cart.fees.participants.map((participant) => participant.savedPaise)))}</b></div></Card></Link>)}</div>}
    </section>
  </div>;
}

export default function HomePage() { return <AppShell><HomeContent /></AppShell>; }

