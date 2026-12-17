"use client";

import { useMemo, useState } from "react";
import { calculateSharedFees, DEFAULT_CONFIG } from "@campus-share/core";
import { ArrowUpRight, IndianRupee, UsersRound } from "lucide-react";
import { Card } from "@/components/ui";
import { formatPaise } from "@/lib/format";

function parseRupees(value: string): number | null {
  const match = /^(\d{1,5})(?:\.(\d{0,2}))?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

const schedule = {
  deliveryBasePaise: DEFAULT_CONFIG.feeDeliveryBasePaise,
  distanceBandPaise: DEFAULT_CONFIG.feeDistanceBandPaise,
  surgeBasisPoints: DEFAULT_CONFIG.feeSurgeBasisPoints,
  packagingByCategoryPaise: DEFAULT_CONFIG.feePackagingByCategoryPaise,
  consolidatedPackagingDiscountBasisPoints: DEFAULT_CONFIG.feeConsolidatedPackagingDiscountBasisPoints,
  platformFeePaise: DEFAULT_CONFIG.feePlatformPaise,
  gstBasisPoints: DEFAULT_CONFIG.feeGstBasisPoints,
  discountPaise: 0,
  pointsToPaise: DEFAULT_CONFIG.pointsToPaise,
  rewardCapPercent: DEFAULT_CONFIG.rewardRedeemCapPercent,
  strategy: DEFAULT_CONFIG.feeSplitStrategy,
} as const;

export function LiveSavingsCalculator() {
  const [priceText, setPriceText] = useState("250");
  const [groupSize, setGroupSize] = useState(3);
  const pricePaise = parseRupees(priceText);
  const comparison = useMemo(() => {
    if (pricePaise === null || pricePaise <= 0) return null;
    const people = Array.from({ length: groupSize }, (_, index) => ({ participantId: `student-${index + 1}`, items: [{ itemId: "meal", category: "MEAL", quantity: 1, unitPricePaise: pricePaise }] }));
    const shared = calculateSharedFees(people, schedule);
    const solo = calculateSharedFees([{ participantId: "solo", items: people[0]?.items ?? [] }], schedule);
    const soloPerStudent = solo.participants[0]?.totalPaise ?? 0;
    const sharedAverage = Math.round(shared.totalPaise / groupSize);
    return { sharedTotal: shared.totalPaise, soloPerStudent, sharedAverage, savedPerStudent: Math.max(0, soloPerStudent - sharedAverage), delivery: shared.deliveryPaise };
  }, [groupSize, pricePaise]);

  return <Card className="relative overflow-hidden border-orange-100 p-6 shadow-2xl shadow-orange-900/10 sm:p-7 dark:border-orange-900"><div className="absolute -right-16 -top-16 h-48 w-48 rounded-full bg-orange-100 blur-3xl dark:bg-orange-950" /><div className="relative"><div className="flex items-center gap-2 text-brand-orange"><IndianRupee size={18} /><p className="text-xs font-black uppercase tracking-[.16em]">Live savings calculator</p></div><h2 className="mt-3 text-2xl font-black">See a fair split before you order</h2><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Compare one shared delivery fee against solo orders using the same sample items and fee rules.</p><div className="mt-5 grid gap-3 sm:grid-cols-2"><label className="text-sm font-bold" htmlFor="calc-price">Meal value per student (₹)<input id="calc-price" inputMode="decimal" value={priceText} onChange={(event) => setPriceText(event.target.value)} className="mt-1 h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" /></label><label className="text-sm font-bold" htmlFor="calc-group">Students sharing<input id="calc-group" type="number" min={2} max={10} value={groupSize} onChange={(event) => setGroupSize(Math.max(2, Math.min(10, Number(event.target.value))))} className="mt-1 h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950" /></label></div>{comparison ? <div className="mt-5 rounded-2xl bg-stone-50 p-4 dark:bg-slate-800"><div className="flex items-center justify-between text-sm"><span>Shared delivery fee ({groupSize} students)</span><b>{formatPaise(comparison.delivery)}</b></div><div className="mt-3 grid grid-cols-2 gap-3 border-t border-stone-200 pt-3 dark:border-slate-700"><div><p className="text-xs text-slate-500">Shared cost / student</p><p className="mt-1 text-xl font-black">{formatPaise(comparison.sharedAverage)}</p></div><div><p className="text-xs text-slate-500">Solo reference</p><p className="mt-1 text-xl font-black">{formatPaise(comparison.soloPerStudent)}</p></div></div><div className="mt-3 flex items-center justify-between rounded-xl bg-emerald-50 px-3 py-2 text-sm font-extrabold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"><span>Estimated saving per student</span><span>{formatPaise(comparison.savedPerStudent)}</span></div><p className="mt-3 text-xs leading-5 text-slate-500">Illustrative calculation using the displayed meal value and local default fee schedule. Each live cart uses its selected restaurant's stored fee schedule.</p></div> : <p role="alert" className="mt-4 text-sm text-rose-700">Enter a meal value up to ₹99,999 with no more than two decimal places.</p>}<div className="mt-5 flex items-center justify-between rounded-xl bg-orange-50 px-4 py-3 text-sm dark:bg-orange-950"><span className="inline-flex items-center gap-2 font-bold"><UsersRound size={16} />One restaurant · one campus drop</span><span className="inline-flex items-center gap-1 font-bold text-brand-orange">Per-paisa split<ArrowUpRight size={15} /></span></div></div></Card>
}

