"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ClipboardList, Send, Star, ThumbsUp } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, FieldLabel, Pill, TextInput } from "@/components/ui";
import { EmptyState, ErrorMessage, ErrorState, LoadingCards, PageHeader, SuccessMessage } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";

interface MessMenu { id: string; date: string; mealType: string; items: string[]; status: string; source: string; isOwnSubmission: boolean; rating: number | null; voteCount: number; accuracyConfirmations: number }

function todayInIndia(): string {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function MessMenuPageContent() {
  const [menus, setMenus] = useState<MessMenu[]>([]);
  const [date, setDate] = useState(todayInIndia());
  const [mealType, setMealType] = useState("DINNER");
  const [text, setText] = useState("");
  const [rating, setRating] = useState(4);
  const [accurate, setAccurate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(() => { setLoading(true); setError(""); apiFetch<MessMenu[]>("/api/v1/mess-menus").then(setMenus).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load the mess menu hub")).finally(() => setLoading(false)); }, []);
  useEffect(() => { load(); }, [load]);
  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const result = await apiFetch<{ items: string[]; status: string }>("/api/v1/mess-menus", { method: "POST", body: JSON.stringify({ date, mealType, text }) }); setMessage(`Submitted ${result.items.join(", ")}. It needs independent confirmation before rewards are earned.`); setText(""); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not submit this menu"); }
    finally { setBusy(false); }
  };
  const vote = async (menu: MessMenu): Promise<void> => {
    setBusy(true); setError(""); setMessage("");
    try { await apiFetch(`/api/v1/mess-menus/${menu.id}/votes`, { method: "POST", body: JSON.stringify({ tasteRating: rating, accuracyVote: accurate }) }); setMessage(accurate ? "Your rating and accuracy check were recorded. Eligible confirmed votes earn points once." : "Your taste rating was recorded without an accuracy confirmation."); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save your menu rating"); }
    finally { setBusy(false); }
  };

  return <div><PageHeader eyebrow="Campus signals · opt in" title="Mess menu hub" description="See what is on the hostel menu, rate how it tastes, and help classmates verify submissions. Student signals need independent confirmation before they earn rewards." />
    {message && <div className="mb-4"><SuccessMessage>{message}</SuccessMessage></div>}{error && <div className="mb-4"><ErrorMessage>{error}</ErrorMessage></div>}
    <div className="grid gap-5 xl:grid-cols-[.85fr_1.15fr]">
      <Card className="h-fit"><div className="flex items-center gap-2 text-brand-orange"><ClipboardList size={18} /><h2 className="text-lg font-extrabold">Submit a mess menu</h2></div><p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">Write the dishes in plain language. A deterministic parser turns it into a structured item list for review.</p><form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4"><div><FieldLabel htmlFor="menu-date">Menu date</FieldLabel><TextInput id="menu-date" type="date" required value={date} onChange={(event) => setDate(event.target.value)} /></div><div><FieldLabel htmlFor="meal-type">Meal</FieldLabel><select id="meal-type" value={mealType} onChange={(event) => setMealType(event.target.value)} className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"><option>BREAKFAST</option><option>LUNCH</option><option>SNACKS</option><option>DINNER</option></select></div><div><FieldLabel htmlFor="menu-items">What is being served?</FieldLabel><textarea id="menu-items" required minLength={3} maxLength={1000} value={text} onChange={(event) => setText(event.target.value)} placeholder="Dal, steamed rice, seasonal vegetable curry, curd" className="min-h-28 w-full rounded-xl border border-stone-200 bg-white p-3 text-sm dark:border-slate-700 dark:bg-slate-950" /></div><Button className="w-full" disabled={busy || text.trim().length < 3}><Send size={15} />Submit for confirmation</Button></form><p className="mt-4 text-xs leading-5 text-slate-500">Submission is available only if you opted in under Settings. Do not include personal information.</p></Card>
      <div>{loading && menus.length === 0 ? <LoadingCards count={3} /> : error && menus.length === 0 ? <ErrorState message={error} retry={load} /> : menus.length === 0 ? <EmptyState title="No menus have been shared yet" description="Start a menu signal or check back when another student posts one." /> : <div className="space-y-4">{menus.map((menu) => <Card key={menu.id}><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{menu.date} · {menu.mealType.toLowerCase()}</p><h3 className="mt-1 text-lg font-extrabold">{menu.items.join(" · ")}</h3></div><Pill className={menu.status === "VERIFIED" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : ""}>{menu.status}</Pill></div><div className="mt-4 flex flex-wrap gap-4 text-sm text-slate-600 dark:text-slate-300"><span><Star className="mr-1 inline text-amber-500" size={15} />{menu.rating === null ? "No rating" : `${menu.rating.toFixed(1)} / 5`}</span><span>{menu.voteCount} community ratings</span>{menu.status === "PENDING" && <span>{menu.accuracyConfirmations}/3 accurate checks</span>}</div>{menu.status === "PENDING" && !menu.isOwnSubmission && <div className="mt-5 border-t border-stone-100 pt-4 dark:border-slate-700"><div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end"><label><FieldLabel htmlFor={`rating-${menu.id}`}>Your taste rating: {rating} / 5</FieldLabel><input id={`rating-${menu.id}`} type="range" min="1" max="5" step="1" value={rating} onChange={(event) => setRating(Number(event.target.value))} className="w-full accent-[#FC8019]" /><span className="sr-only">Choose a taste rating from one to five stars</span></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={accurate} onChange={(event) => setAccurate(event.target.checked)} className="accent-[#FC8019]" /><ThumbsUp size={15} />Menu is accurate</label></div><Button className="mt-3" size="sm" variant="secondary" disabled={busy} onClick={() => void vote(menu)}><Check size={14} />Submit my rating</Button></div>}{menu.isOwnSubmission && menu.status === "PENDING" && <p className="mt-4 rounded-xl bg-amber-50 p-3 text-xs text-amber-900 dark:bg-amber-950 dark:text-amber-100">Your submission cannot confirm itself. Another student or a campus admin must verify it.</p>}</Card>)}</div>}</div>
    </div>
  </div>;
}

export default function MessMenuPage() { return <AppShell><MessMenuPageContent /></AppShell>; }

