"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, PackageCheck, ShoppingBag } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Pill } from "@/components/ui";
import { EmptyState, ErrorState, LoadingCards, PageHeader } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatCampusTime, formatPaise } from "@/lib/format";

interface OrderRow { cartId: string; restaurant: string; restaurantId: string; order: { id: string; status: string; totalPaise: number; placedAt: string; deliveredAt: string | null; timeline: unknown } | null; paymentStatus: string; paidPaise: number; soloReferencePaise: number; savedPaise: number; items: { name: string; qty: number; unitPricePaise: number }[] }

function OrdersContent() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const load = useCallback(() => { setLoading(true); setError(""); apiFetch<OrderRow[]>("/api/v1/orders").then(setOrders).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load your orders")).finally(() => setLoading(false)); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (!orders.some((entry) => entry.order && !["DELIVERED", "CANCELLED"].includes(entry.order.status))) return; const timer = window.setInterval(load, 15000); return () => window.clearInterval(timer); }, [orders, load]);
  if (loading && orders.length === 0) return <LoadingCards count={3} />;
  if (error && orders.length === 0) return <ErrorState message={error} retry={load} />;
  return <div><PageHeader eyebrow="Order history" title="Your group orders" description="Review your own item totals, exact payment, and savings versus the solo reference calculation. Active orders refresh automatically." />
    {orders.length === 0 ? <EmptyState title="No completed or placed group orders" description="When a shared cart is paid and placed, its timeline and your savings appear here." action={<Link href="/browse"><Button>Browse food<ArrowRight size={16} /></Button></Link>} /> : <div className="space-y-4">{orders.map((entry) => <Card key={entry.cartId}><div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2"><PackageCheck className="text-brand-orange" size={19} /><h2 className="text-lg font-extrabold">{entry.restaurant}</h2><Pill>{entry.order?.status.replaceAll("_", " ") ?? entry.paymentStatus}</Pill></div><p className="mt-2 text-sm text-slate-500">{entry.order ? `Placed ${formatCampusTime(entry.order.placedAt)}` : "Order status pending"} · {entry.items.map((item) => `${item.name} × ${item.qty}`).join(" · ")}</p></div><Link href={`/browse/${entry.restaurantId}`}><Button variant="secondary" size="sm"><ShoppingBag size={15} />Order again as a group</Button></Link></div>
      <div className="mt-5 grid gap-3 border-t border-stone-100 pt-4 sm:grid-cols-3 dark:border-slate-700"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">You paid</p><p className="mt-1 text-xl font-black">{formatPaise(entry.paidPaise)}</p></div><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Solo reference</p><p className="mt-1 text-xl font-black">{formatPaise(entry.soloReferencePaise)}</p></div><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Saved</p><p className="mt-1 text-xl font-black text-brand-green">{formatPaise(entry.savedPaise)}</p></div></div>
      {entry.order && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-stone-50 p-4 dark:bg-slate-800"><div><p className="font-bold">Tracking timeline</p><p className="mt-1 text-sm text-slate-500">{entry.order.status === "DELIVERED" && entry.order.deliveredAt ? `Delivered ${formatCampusTime(entry.order.deliveredAt)}` : "The local mock order advances from the background tracking job."}</p></div><span aria-live="polite" className="rounded-full bg-white px-3 py-1 text-sm font-bold text-brand-orange dark:bg-slate-900">{entry.order.status.replaceAll("_", " ")}</span></div>}
    </Card>)}</div>}
  </div>;
}

export default function OrdersPage() { return <AppShell><OrdersContent /></AppShell>; }

