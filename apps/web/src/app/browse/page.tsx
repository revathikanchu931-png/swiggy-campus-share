"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Clock3, Search, Star, Utensils } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Pill, TextInput } from "@/components/ui";
import { EmptyState, ErrorState, LoadingCards, PageHeader } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatPaise } from "@/lib/format";

interface Restaurant { id: string; name: string; cuisines: string[]; rating: number; etaMinutes: number; minimumPaise: number; menuItemCount: number; lowestPricePaise: number | null; vegetarianOptions: boolean }

function BrowseContent() {
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [query, setQuery] = useState("");
  const [cuisine, setCuisine] = useState("");
  const [vegOnly, setVegOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const load = useCallback(() => {
    setLoading(true); setError("");
    const params = new URLSearchParams();
    if (query.trim()) params.set("query", query.trim());
    if (cuisine) params.set("cuisine", cuisine);
    if (vegOnly) params.set("vegOnly", "true");
    apiFetch<Restaurant[]>(`/api/v1/restaurants?${params}`).then(setRestaurants).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load restaurants")).finally(() => setLoading(false));
  }, [query, cuisine, vegOnly]);
  useEffect(() => { load(); }, [load]);
  const cuisines = [...new Set(restaurants.flatMap((restaurant) => restaurant.cuisines))].sort();

  return <div><PageHeader eyebrow="One drop point. More choice." title="Browse campus food" description="Pick one serviceable restaurant, add your meal, then invite your hostel to share the cart and delivery fees." />
    <form onSubmit={(event) => { event.preventDefault(); load(); }} className="mb-6 grid gap-3 sm:grid-cols-[1fr_190px_auto_auto]">
      <label className="relative"><span className="sr-only">Search restaurant or cuisine</span><Search className="absolute left-3 top-3 text-slate-400" size={17} /><TextInput className="pl-10" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Restaurant or cuisine" /></label>
      <label><span className="sr-only">Cuisine</span><select value={cuisine} onChange={(event) => setCuisine(event.target.value)} className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">All cuisines</option>{cuisines.map((item) => <option key={item}>{item}</option>)}</select></label>
      <label className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 text-sm font-semibold dark:border-slate-700 dark:bg-slate-900"><input type="checkbox" checked={vegOnly} onChange={(event) => setVegOnly(event.target.checked)} className="accent-[#FC8019]" />Vegetarian</label>
      <Button type="submit" variant="secondary"><Search size={16} />Search</Button>
    </form>
    {loading && restaurants.length === 0 ? <LoadingCards count={6} /> : error && restaurants.length === 0 ? <ErrorState message={error} retry={load} /> : restaurants.length === 0 ? <EmptyState title="No restaurants match those filters" description="Try a broader search or clear the cuisine and vegetarian filters." action={<Button variant="secondary" onClick={() => { setQuery(""); setCuisine(""); setVegOnly(false); }}>Clear filters</Button>} /> : <><div className="mb-3 text-sm text-slate-500">{restaurants.length} campus restaurants</div><div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{restaurants.map((restaurant) => <Link href={`/browse/${restaurant.id}`} key={restaurant.id}><Card className="h-full transition hover:-translate-y-0.5 hover:border-orange-200"><div className="flex items-start justify-between gap-4"><div className="grid h-14 w-14 place-items-center rounded-2xl bg-orange-50 text-brand-orange dark:bg-orange-950"><Utensils size={23} /></div><Pill className="bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"><Clock3 size={12} className="mr-1" />{restaurant.etaMinutes} min</Pill></div><h2 className="mt-4 text-lg font-extrabold">{restaurant.name}</h2><p className="mt-1 text-sm text-slate-500">{restaurant.cuisines.join(" · ")}</p><div className="mt-4 flex flex-wrap gap-2"><Pill className="bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"><Star size={12} className="mr-1 fill-current text-amber-500" />{restaurant.rating.toFixed(1)}</Pill><Pill className="bg-stone-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">{restaurant.menuItemCount} items</Pill>{restaurant.vegetarianOptions && <Pill className="bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">Veg options</Pill>}</div><div className="mt-5 flex items-center justify-between border-t border-stone-100 pt-4 text-sm dark:border-slate-700"><span className="text-slate-500">{restaurant.minimumPaise > 0 ? `Min. order ${formatPaise(restaurant.minimumPaise)}` : "No restaurant minimum"}</span><span className="inline-flex items-center gap-1 font-bold text-brand-orange">See menu<ArrowRight size={15} /></span></div></Card></Link>)}</div></>}
    {error && restaurants.length > 0 && <p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900">Results may be out of date while the service reconnects.</p>}
  </div>;
}

export default function BrowsePage() { return <AppShell><BrowseContent /></AppShell>; }

