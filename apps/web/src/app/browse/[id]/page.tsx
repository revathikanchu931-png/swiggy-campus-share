"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowLeft, Minus, Plus, ShoppingBag, Utensils } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Pill } from "@/components/ui";
import { ErrorMessage, ErrorState, LoadingCards, PageHeader, SuccessMessage } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatPaise } from "@/lib/format";

interface MenuData { restaurant: { id: string; name: string; etaMinutes: number; minimumPaise: number }; items: { id: string; name: string; description: string; pricePaise: number; prepMinutes: number; category: string; veg: boolean; available: boolean; priceChanged: boolean }[] }

function RestaurantMenu() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<MenuData | null>(null);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(() => { setLoading(true); setError(""); apiFetch<MenuData>(`/api/v1/restaurants/${params.id}/menu`).then(setData).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load the live menu")).finally(() => setLoading(false)); }, [params.id]);
  useEffect(() => { load(); }, [load]);
  const selectedItems = useMemo(() => data?.items.filter((item) => (qty[item.id] ?? 0) > 0) ?? [], [data, qty]);
  const subtotal = selectedItems.reduce((sum, item) => sum + item.pricePaise * (qty[item.id] ?? 0), 0);

  const startCart = async (): Promise<void> => {
    if (!data || selectedItems.length === 0) return;
    setBusy(true); setError(""); setMessage("");
    try {
      const cart = await apiFetch<{ id: string }>("/api/v1/carts", { method: "POST", headers: { "Idempotency-Key": `cart:${crypto.randomUUID()}` }, body: JSON.stringify({ restaurantId: data.restaurant.id }) });
      try {
        for (const item of selectedItems) await apiFetch(`/api/v1/carts/${cart.id}/items`, { method: "POST", body: JSON.stringify({ menuItemId: item.id, qty: qty[item.id] }) });
      } catch {
        setMessage("Your cart is open. One menu item needs review; you can finish editing in the cart room.");
        router.push(`/cart/${cart.id}`);
        return;
      }
      router.push(`/cart/${cart.id}`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not start the shared cart"); }
    finally { setBusy(false); }
  };

  if (loading && !data) return <AppShell><LoadingCards count={4} /></AppShell>;
  if (error && !data) return <AppShell><ErrorState message={error} retry={load} /></AppShell>;
  if (!data) return null;
  return <AppShell><div><Link href="/browse" className="mb-5 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-brand-orange"><ArrowLeft size={15} />Back to restaurants</Link><PageHeader eyebrow={`${data.restaurant.etaMinutes} minute campus delivery`} title={data.restaurant.name} description={`Choose items for your hostel cart. Restaurant minimum: ${formatPaise(data.restaurant.minimumPaise)}.`} />
    {message && <div className="mb-4"><SuccessMessage>{message}</SuccessMessage></div>}{error && <div className="mb-4"><ErrorMessage>{error}</ErrorMessage></div>}
    {data.items.some((item) => item.priceChanged) && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Some menu prices changed. Review the updated item prices before adding them.</p>}
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]"><div className="space-y-3">{data.items.map((item) => <Card key={item.id} className="flex items-center gap-4 p-4"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-orange-50 text-brand-orange dark:bg-orange-950"><Utensils size={20} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h2 className="font-extrabold">{item.name}</h2>{item.veg && <span className="h-3 w-3 rounded-sm border-2 border-emerald-600" aria-label="Vegetarian" title="Vegetarian" />}{item.priceChanged && <Pill className="bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100">Price updated</Pill>}</div><p className="mt-1 text-sm text-slate-500">{item.description} · {item.prepMinutes} min prep</p><p className="mt-2 font-bold">{formatPaise(item.pricePaise)}</p></div><div className="flex items-center gap-2"><Button variant="secondary" size="sm" aria-label={`Remove one ${item.name}`} disabled={!qty[item.id]} onClick={() => setQty((current) => ({ ...current, [item.id]: Math.max(0, (current[item.id] ?? 0) - 1) }))}><Minus size={14} /></Button><span className="w-5 text-center font-bold">{qty[item.id] ?? 0}</span><Button variant="secondary" size="sm" aria-label={`Add one ${item.name}`} onClick={() => setQty((current) => ({ ...current, [item.id]: Math.min(20, (current[item.id] ?? 0) + 1) }))}><Plus size={14} /></Button></div></Card>)}</div>
      <Card className="h-fit lg:sticky lg:top-24"><div className="flex items-center gap-2 text-brand-orange"><ShoppingBag size={18} /><p className="font-extrabold">Your cart starter</p></div><p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{selectedItems.length ? `${selectedItems.reduce((sum, item) => sum + (qty[item.id] ?? 0), 0)} items selected` : "Add at least one item to start your hostel cart."}</p><div className="mt-4 flex justify-between border-t border-stone-100 pt-4 text-sm dark:border-slate-700"><span>Item subtotal</span><b>{formatPaise(subtotal)}</b></div><p className="mt-3 text-xs leading-5 text-slate-500">Delivery, packaging, tax and eligible rewards are calculated transparently in the cart room after others join.</p><Button className="mt-5 w-full" disabled={selectedItems.length === 0 || busy} onClick={() => void startCart()}>{busy ? "Opening cart…" : "Open a hostel cart"}<ArrowLeft className="rotate-180" size={16} /></Button></Card>
    </div></div></AppShell>;
}

export default function RestaurantMenuPage() { return <RestaurantMenu />; }

