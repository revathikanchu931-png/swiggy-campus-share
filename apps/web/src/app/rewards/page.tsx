"use client";

import { useCallback, useEffect, useState } from "react";
import { Gift, History, Sparkles } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Card, Pill } from "@/components/ui";
import { EmptyState, ErrorState, LoadingCards, MetricCard, PageHeader } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatCampusTime } from "@/lib/format";

interface RewardsData { balance: number; pointsToPaise: number; maxRedemptionPercent: number; ledger: { id: string; type: string; points: number; reason: string; refId: string | null; createdAt: string }[]; rules: { key: string; points: number; dailyCap: number; weeklyCap: number }[] }

function RewardsContent() {
  const [data, setData] = useState<RewardsData | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => { setLoading(true); setError(""); apiFetch<RewardsData>("/api/v1/rewards").then(setData).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load your rewards")).finally(() => setLoading(false)); }, []);
  useEffect(() => { load(); }, [load]);
  if (loading && !data) return <LoadingCards count={3} />;
  if (error && !data) return <ErrorState message={error} retry={load} />;
  if (!data) return null;
  return <div><PageHeader eyebrow="Every campus signal counts" title="Student rewards" description="Points are awarded only after a menu or event is verified, or when a shared cart is delivered. The append-only ledger keeps the full history." />
    <section className="grid gap-4 sm:grid-cols-3"><MetricCard label="Available balance" value={`${data.balance} pts`} detail="Balance reconciles from the ledger" icon={<Sparkles size={18} />} /><MetricCard label="At redemption rate" value={`₹${(data.pointsToPaise / 100).toFixed(2)} / point`} detail={`Up to ${data.maxRedemptionPercent}% of your eligible order share`} icon={<Gift size={18} />} /><MetricCard label="Redeem at checkout" value="Cart room" detail="Choose points before individual payment" icon={<History size={18} />} /></section>
    <section className="mt-8 grid gap-5 xl:grid-cols-[.8fr_1.2fr]"><Card><h2 className="text-lg font-extrabold">Ways to earn</h2><div className="mt-4 space-y-3">{data.rules.map((rule) => <div key={rule.key} className="flex items-start justify-between gap-4 border-b border-stone-100 pb-3 last:border-0 dark:border-slate-700"><div><p className="font-bold">{rule.key.replaceAll("_", " ").toLowerCase().replace(/^./, (character) => character.toUpperCase())}</p><p className="mt-1 text-xs text-slate-500">Daily cap {rule.dailyCap} pts · weekly cap {rule.weeklyCap} pts</p></div><Pill>+{rule.points} pts</Pill></div>)}</div><p className="mt-4 text-xs leading-5 text-slate-500">Signal rewards require consent, independent verification or campus admin approval, and your campus account must remain verified.</p></Card>
      <Card><div className="flex items-center gap-2"><History className="text-brand-orange" size={18} /><h2 className="text-lg font-extrabold">Full ledger history</h2></div>{data.ledger.length === 0 ? <div className="mt-4"><EmptyState title="No points yet" description="Submit an opt-in campus signal or complete a shared cart to see ledger entries here." /></div> : <div className="mt-4 divide-y divide-stone-100 dark:divide-slate-700">{data.ledger.map((entry) => <div key={entry.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div><p className="font-bold">{entry.reason}</p><p className="mt-1 text-xs text-slate-500">{formatCampusTime(entry.createdAt)} · {entry.type.replaceAll("_", " ")}</p></div><span className={`font-black ${entry.points < 0 ? "text-rose-600" : "text-emerald-700 dark:text-emerald-300"}`}>{entry.points > 0 ? "+" : ""}{entry.points} pts</span></div>)}</div>}</Card></section>
  </div>;
}

export default function RewardsPage() { return <AppShell><RewardsContent /></AppShell>; }

