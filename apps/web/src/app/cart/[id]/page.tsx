"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, Check, Clock3, Copy, Minus, PackageCheck, Plus, Share2, ShieldCheck, UsersRound } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Pill, TextInput } from "@/components/ui";
import { EmptyState, ErrorMessage, ErrorState, LoadingCards, PageHeader, SuccessMessage } from "@/components/page-ui";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { formatCampusTime, formatPaise } from "@/lib/format";

interface CartView {
  id: string; status: string; version: number; opensAt: string | null; closesAt: string | null; paymentDeadline: string | null; extendedAt: string | null; hostUserId: string; hostelId: string;
  minParticipants: number; minSubtotalPaise: number; restaurant: { id: string; name: string; etaMinutes: number }; host: { id: string; name: string };
  participants: { id: string; name: string; joinedAt: string; paymentStatus: string; paidPaise: number; rewardPointsRequested: number }[];
  items: { id: string; userId: string; userName: string; menuItemId: string; name: string; qty: number; unitPricePaise: number; category: string; notes: string }[];
  fees: { subtotalPaise: number; deliveryPaise: number; packagingPaise: number; platformPaise: number; taxPaise: number; discountPaise: number; rewardPaise: number; totalPaise: number; participants: { participantId: string; subtotalPaise: number; deliveryPaise: number; packagingPaise: number; platformPaise: number; taxPaise: number; discountPaise: number; rewardPaise: number; totalPaise: number; soloReferencePaise: number; savedPaise: number }[] };
  feeSchedule: { pointsToPaise: number };
  order: { id: string; status: string; totalPaise: number; timeline: unknown } | null;
  batch: { id: string; riderRef: string | null; status: string; metrics: unknown } | null;
}
interface CurrentUser { id: string; name: string; hostelId: string | null; role: string }
interface MenuItems { items: { id: string; name: string; pricePaise: number; available: boolean; veg: boolean }[] }

function statusColor(status: string): string {
  if (["DELIVERED", "PAID", "ACCEPTED"].includes(status)) return "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200";
  if (["FAILED", "REFUNDED", "CANCELLED", "EXPIRED_UNDERFILLED", "FAILED_PAYMENT"].includes(status)) return "bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200";
  return "bg-orange-50 text-orange-800 dark:bg-orange-950 dark:text-orange-200";
}

function Countdown({ closesAt }: { closesAt: string | null }) {
  const [secondsLeft, setSecondsLeft] = useState(0);
  useEffect(() => {
    if (!closesAt) return;
    const update = (): void => setSecondsLeft(Math.max(0, Math.ceil((new Date(closesAt).getTime() - Date.now()) / 1000)));
    update(); const timer = window.setInterval(update, 1000); return () => window.clearInterval(timer);
  }, [closesAt]);
  return <span aria-live={secondsLeft % 60 === 0 ? "polite" : "off"} className="font-mono text-lg font-black">{String(Math.floor(secondsLeft / 60)).padStart(2, "0")}:{String(secondsLeft % 60).padStart(2, "0")}</span>;
}

function CartRoom() {
  const params = useParams<{ id: string }>();
  const [cart, setCart] = useState<CartView | null>(null);
  const [user, setUser] = useState<CurrentUser | null>(null);
  const [menu, setMenu] = useState<MenuItems | null>(null);
  const [rewardBalance, setRewardBalance] = useState(0);
  const [points, setPoints] = useState(0);
  const [failureDemo, setFailureDemo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [sharing, setSharing] = useState(false);
  const [live, setLive] = useState(false);
  const [offline, setOffline] = useState(false);
  const [shareUrl, setShareUrl] = useState("");

  const load = useCallback(async (): Promise<void> => {
    try {
      const [nextCart, currentUser, rewards] = await Promise.all([apiFetch<CartView>(`/api/v1/carts/${params.id}`), apiFetch<CurrentUser>("/api/v1/me"), apiFetch<{ balance: number }>("/api/v1/rewards")]);
      setCart(nextCart); setUser(currentUser); setRewardBalance(rewards.balance); setOffline(false);
    } catch (reason) {
      if (reason instanceof ClientApiError && reason.status === 401) window.location.assign("/login");
      else { setOffline(true); setError(reason instanceof Error ? reason.message : "Could not refresh the cart"); }
    } finally { setLoading(false); }
  }, [params.id]);

  useEffect(() => { void load(); const source = new EventSource(`/api/v1/carts/${params.id}/stream`); const polling = window.setInterval(() => void load(), 5000);
    source.onopen = () => { setLive(true); };
    source.onmessage = () => { void load(); };
    for (const eventName of ["cart.snapshot", "cart.status", "cart.order", "cart.item", "cart.participant", "cart.payment", "cart.fees", "cart.extended"]) source.addEventListener(eventName, () => { void load(); });
    source.onerror = () => { setLive(false); };
    return () => { source.close(); window.clearInterval(polling); };
  }, [load, params.id]);

  useEffect(() => { setShareUrl(window.location.href); }, []);

  useEffect(() => { if (!cart) return; apiFetch<MenuItems>(`/api/v1/restaurants/${cart.restaurant.id}/menu`).then(setMenu).catch(() => setMenu(null)); }, [cart?.restaurant.id]);

  const ownParticipant = cart?.participants.find((participant) => participant.id === user?.id);
  const ownFees = cart?.fees.participants.find((participant) => participant.participantId === user?.id);
  const isHost = Boolean(cart && user && cart.hostUserId === user.id);
  const activeParticipants = cart?.participants.filter((participant) => !["FAILED", "REFUNDED"].includes(participant.paymentStatus)) ?? [];
  const subtotal = cart?.items.reduce((sum, item) => sum + item.qty * item.unitPricePaise, 0) ?? 0;

  const addItem = async (itemId: string): Promise<void> => {
    const item = menu?.items.find((entry) => entry.id === itemId);
    if (!item) return;
    try { await apiFetch(`/api/v1/carts/${params.id}/items`, { method: "POST", body: JSON.stringify({ menuItemId: item.id, qty: 1 }) }); setMessage(`${item.name} added to your order.`); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not add that item"); }
  };
  const removeItem = async (itemId: string): Promise<void> => {
    try { await apiFetch(`/api/v1/carts/${params.id}/items/${itemId}`, { method: "DELETE" }); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not remove that item"); }
  };
  const joinCart = async (): Promise<void> => {
    try { await apiFetch(`/api/v1/carts/${params.id}/join`, { method: "POST" }); setMessage("You joined the hostel cart. Add your items before the timer ends."); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not join this cart"); }
  };
  const applyPoints = async (): Promise<void> => {
    try { await apiFetch(`/api/v1/carts/${params.id}/rewards`, { method: "POST", headers: { "Idempotency-Key": `cart-rewards:${params.id}:${user?.id}:${points}` }, body: JSON.stringify({ points }) }); setMessage("Your reward selection is included in the updated fee split."); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not apply rewards"); }
  };
  const pay = async (): Promise<void> => {
    try { await apiFetch(`/api/v1/carts/${params.id}/payments`, { method: "POST", headers: { "Idempotency-Key": `payment:${params.id}:${user?.id}` }, body: JSON.stringify({ simulateFailure: failureDemo }) }); setMessage(failureDemo ? "The mock payment failed; your items were removed and the remaining cart was recalculated." : "Payment confirmed. When everyone has paid, the restaurant receives the order."); setFailureDemo(false); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Payment could not be completed"); }
  };
  const extend = async (): Promise<void> => {
    try { await apiFetch(`/api/v1/carts/${params.id}/extend`, { method: "POST", body: JSON.stringify({ minutes: 5 }) }); setMessage("The cart has been extended by five minutes."); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "This cart could not be extended"); }
  };
  const lock = async (): Promise<void> => {
    try { await apiFetch(`/api/v1/carts/${params.id}/lock`, { method: "POST" }); setMessage("The cart is locked. Participants can now pay their share."); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Cart could not be locked"); }
  };
  const copyLink = async (): Promise<void> => { try { await navigator.clipboard.writeText(shareUrl); setMessage("Invite link copied."); } catch { setMessage(`Invite link: ${shareUrl}`); } };

  if (loading && !cart) return <AppShell><LoadingCards count={3} /></AppShell>;
  if (error && !cart) return <AppShell><ErrorState message={error} retry={() => void load()} /></AppShell>;
  if (!cart || !user) return null;

  return <AppShell><div>
    <Link href="/home" className="mb-5 inline-flex items-center gap-1 text-sm font-semibold text-slate-500 hover:text-brand-orange"><ArrowLeft size={15} />Back to hostel pulse</Link>
    <PageHeader eyebrow={`${cart.host.name} · ${cart.restaurant.name}`} title="Shared cart room" description="One restaurant, one hostel drop point. Your item choices stay yours; shared fees are split fairly across participants." action={<div className="flex items-center gap-2 rounded-2xl bg-orange-50 px-4 py-3 text-brand-orange dark:bg-orange-950"><Clock3 size={18} /><Countdown closesAt={cart.status === "LOCKED" ? cart.paymentDeadline : cart.closesAt} /></div>} />
    {offline && <p role="status" className="mb-4 rounded-xl bg-amber-50 p-3 text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">Live updates paused. Polling will resume when the connection returns.</p>}
    {error && <div className="mb-4"><ErrorMessage>{error}</ErrorMessage></div>}{message && <div className="mb-4"><SuccessMessage>{message}</SuccessMessage></div>}
    <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
      <div className="space-y-5">
        <Card><div className="flex flex-wrap items-start justify-between gap-4"><div><div className="flex items-center gap-2"><h2 className="text-xl font-extrabold">{cart.restaurant.name}</h2><Pill className={statusColor(cart.status)}>{cart.status.replaceAll("_", " ")}</Pill></div><p className="mt-1 text-sm text-slate-500">{activeParticipants.length} participants · minimum {cart.minParticipants} · items {formatPaise(subtotal)} / min {formatPaise(cart.minSubtotalPaise)}</p></div><div className="flex gap-2"><Button variant="secondary" size="sm" onClick={() => setSharing(!sharing)}><Share2 size={15} />Invite peers</Button>{isHost && cart.status === "OPEN" && !cart.extendedAt && <Button variant="secondary" size="sm" onClick={() => void extend()}>Extend 5 min</Button>}</div></div>
          {sharing && <div className="mt-5 grid gap-4 rounded-2xl bg-stone-50 p-4 sm:grid-cols-[auto_1fr] dark:bg-slate-800"><div className="rounded-xl bg-white p-2"><QRCodeSVG value={shareUrl} size={112} aria-label="QR code for the hostel cart invite" /></div><div><h3 className="font-extrabold">Invite your hostel group</h3><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">The cart closes at {cart.closesAt ? formatCampusTime(cart.closesAt) : "the end of its window"}. Join from a verified campus account.</p><div className="mt-3 flex flex-wrap gap-2"><Button size="sm" variant="secondary" onClick={() => void copyLink()}><Copy size={14} />Copy link</Button><a className="inline-flex h-9 items-center gap-2 rounded-full bg-emerald-600 px-4 text-sm font-bold text-white hover:bg-emerald-700" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`Join my hostel meal cart: ${shareUrl}`)}`}>Share on WhatsApp</a></div></div></div>}
          <div className="mt-5 flex flex-wrap gap-2" aria-live="polite"><Pill className={statusColor(live ? "ACCEPTED" : "PENDING")}>{live ? "Live updates connected" : "Checking for live updates"}</Pill><Pill>{cart.participants.length} joined</Pill><Pill>{cart.participants.filter((participant) => participant.paymentStatus === "PAID").length} paid</Pill></div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">{cart.participants.map((participant) => <div key={participant.id} className="flex items-center justify-between rounded-2xl border border-stone-100 p-3 dark:border-slate-700"><div className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-full bg-orange-100 font-black text-orange-800">{participant.name.slice(0, 1).toUpperCase()}</span><div><p className="font-bold">{participant.name}{participant.id === cart.hostUserId && <span className="ml-1 text-xs text-slate-500">host</span>}</p><p className="text-xs text-slate-500">{cart.items.filter((item) => item.userId === participant.id).length} item lines</p></div></div><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${statusColor(participant.paymentStatus)}`}>{participant.paymentStatus}</span></div>)}</div>
        </Card>
        <Card><div className="flex items-start justify-between gap-4"><div><h2 className="text-xl font-extrabold">Everyone’s items</h2><p className="mt-1 text-sm text-slate-500">Only you can edit or remove your own items while the cart is open.</p></div>{cart.status === "OPEN" && !ownParticipant && <Button onClick={() => void joinCart()}><Plus size={16} />Join this cart</Button>}</div>
          {cart.items.length === 0 ? <div className="mt-5"><EmptyState title="No meal items yet" description="Join the cart, then add the items you want before it closes." /></div> : <div className="mt-4 divide-y divide-stone-100 dark:divide-slate-700">{cart.items.map((item) => <div key={item.id} className="flex items-center gap-3 py-3"><div className="flex-1"><p className="font-bold">{item.name} <span className="font-normal text-slate-500">× {item.qty}</span></p><p className="text-xs text-slate-500">{item.userName}{item.notes ? ` · ${item.notes}` : ""}</p></div><b>{formatPaise(item.unitPricePaise * item.qty)}</b>{item.userId === user.id && cart.status === "OPEN" && <Button size="sm" variant="quiet" aria-label={`Remove ${item.name} from your order`} onClick={() => void removeItem(item.id)}><Minus size={15} /></Button>}</div>)}</div>}
          {cart.status === "OPEN" && ownParticipant && menu && <div className="mt-5 border-t border-stone-100 pt-4 dark:border-slate-700"><h3 className="font-extrabold">Add from the menu</h3><div className="mt-2 flex flex-wrap gap-2">{menu.items.filter((item) => item.available).map((item) => <Button key={item.id} variant="secondary" size="sm" onClick={() => void addItem(item.id)}><Plus size={13} />{item.name} · {formatPaise(item.pricePaise)}</Button>)}</div></div>}
        </Card>
        {cart.status === "LOCKED" && <Card className="border-orange-200 bg-orange-50/60 dark:border-orange-900 dark:bg-orange-950/20"><div className="flex items-center gap-2"><ShieldCheck className="text-brand-orange" /><h2 className="text-xl font-extrabold">Your payment</h2></div><p className="mt-2 text-sm text-slate-600 dark:text-slate-300">The 3-minute payment window closes {cart.paymentDeadline ? formatCampusTime(cart.paymentDeadline) : "soon"}. Demo payments use a local mock; no real charge is made.</p><div className="mt-4 flex flex-wrap items-center gap-4"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">Your exact share</p><p className="text-3xl font-black">{formatPaise(ownFees?.totalPaise ?? 0)}</p></div><div className="text-sm text-brand-green"><b>{formatPaise(ownFees?.savedPaise ?? 0)} saved</b><div className="text-xs text-slate-500">vs solo with the same fee inputs</div></div></div>
          {ownParticipant?.paymentStatus === "PENDING" && <><div className="mt-5 flex flex-wrap items-center gap-2"><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={failureDemo} onChange={(event) => setFailureDemo(event.target.checked)} className="accent-[#FC8019]" />Simulate a failed mock payment</label></div><Button className="mt-4" size="lg" onClick={() => void pay()} disabled={!ownFees}><ShieldCheck size={17} />Confirm mock payment</Button></>}
          {ownParticipant?.paymentStatus === "PAID" && <p className="mt-4 inline-flex items-center gap-2 font-bold text-emerald-700 dark:text-emerald-300"><Check size={17} />Payment confirmed · {formatPaise(ownParticipant.paidPaise)}</p>}
        </Card>}
        {cart.order && <Card><div className="flex items-center gap-3"><PackageCheck className="text-brand-orange" /><div><h2 className="text-xl font-extrabold">Order tracking</h2><p className="text-sm text-slate-500">{cart.restaurant.name} · {cart.order.status}</p></div></div><div className="mt-5 grid gap-3 sm:grid-cols-4">{["PLACED", "PREPARING", "PICKED_UP", "DELIVERED"].map((status) => { const done = ["PLACED", "PREPARING", "PICKED_UP", "DELIVERED"].indexOf(cart.order?.status ?? "PLACED") >= ["PLACED", "PREPARING", "PICKED_UP", "DELIVERED"].indexOf(status); return <div key={status} className={`rounded-2xl p-3 text-center text-xs font-bold ${done ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-stone-100 text-slate-500 dark:bg-slate-800"}`}><span className="block text-base">{done ? "✓" : "·"}</span>{status.replaceAll("_", " ")}</div>; })}</div>{cart.batch && <p className="mt-4 rounded-xl bg-stone-50 p-3 text-sm dark:bg-slate-800"><UsersRound className="mr-2 inline" size={15} />Batched for one rider trip · {cart.batch.riderRef ?? "rider assigned"}</p>}</Card>}
      </div>
      <aside className="space-y-5"><Card className="xl:sticky xl:top-24"><h2 className="text-lg font-extrabold">Transparent fee split</h2><p className="mt-1 text-sm text-slate-500">Costs shared from this cart’s actual items.</p><div className="mt-5 space-y-3 text-sm">{[["Items", cart.fees.subtotalPaise], ["Shared delivery", cart.fees.deliveryPaise], ["Packaging", cart.fees.packagingPaise], ["Platform fee", cart.fees.platformPaise], ["Tax", cart.fees.taxPaise], ["Discount", -cart.fees.discountPaise], ["Rewards", -cart.fees.rewardPaise]].map(([label, value]) => <div key={label} className="flex justify-between"><span className="text-slate-600 dark:text-slate-300">{label}</span><b>{formatPaise(Number(value))}</b></div>)}</div><div className="mt-4 flex justify-between border-t border-stone-200 pt-4 text-base dark:border-slate-700"><b>All participants</b><b>{formatPaise(cart.fees.totalPaise)}</b></div>
          {ownParticipant && ownParticipant.paymentStatus === "PENDING" && cart.status !== "PLACED" && <div className="mt-5 rounded-2xl bg-stone-50 p-4 dark:bg-slate-800"><label htmlFor="reward-points" className="text-sm font-extrabold">Use reward points</label><p className="mt-1 text-xs text-slate-500">Balance: {rewardBalance} points · {cart.feeSchedule.pointsToPaise} paise per point, capped by the order share.</p><div className="mt-3 flex gap-2"><TextInput id="reward-points" inputMode="numeric" type="number" min={0} max={rewardBalance} value={points} onChange={(event) => setPoints(Math.max(0, Math.min(rewardBalance, Number(event.target.value))))} /><Button variant="secondary" onClick={() => void applyPoints()}>Apply</Button></div></div>}
          {isHost && cart.status === "OPEN" && <Button className="mt-4 w-full" variant="secondary" onClick={() => void lock()} disabled={Boolean(cart.closesAt && new Date(cart.closesAt).getTime() > Date.now())}>Close and check cart</Button>}
          <p className="mt-4 text-xs leading-5 text-slate-500">Delivery uses {cart.participants.length} participant split(s). Rounding is reconciled to the paisa; totals always match.</p>
        </Card></aside>
    </div>
  </div></AppShell>;
}

export default function CartPage() { return <CartRoom />; }

