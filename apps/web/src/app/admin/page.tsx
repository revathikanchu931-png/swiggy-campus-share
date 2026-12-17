"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, ShieldAlert, ShieldCheck, Trash2 } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, Pill } from "@/components/ui";
import { EmptyState, ErrorMessage, ErrorState, LoadingCards, PageHeader, SuccessMessage } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatCampusTime } from "@/lib/format";

interface Queue { menus: { id: string; date: string; mealType: string; items: string[]; hostel: { name: string }; source: string }[]; events: { id: string; title: string; type: string; startsAt: string; expectedParticipants: number; source: string }[]; flags: { id: string; reason: string; severity: string; createdAt: string; user: { name: string; email: string } }[] }

function AdminContent() {
  const [queue, setQueue] = useState<Queue | null>(null);
  const [hostels, setHostels] = useState<{ id: string; name: string; gateCurfewTime: string | null; dropPointLabel: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState("");
  const load = useCallback(async () => { setLoading(true); setError(""); try { const [moderation, campuses, me] = await Promise.all([apiFetch<Queue>("/api/v1/admin/moderation"), apiFetch<{ id: string; hostels: QueueHostel[] }[]>("/api/v1/campuses"), apiFetch<{ campusId: string }>("/api/v1/me")]); setQueue(moderation); setHostels(campuses.find((campus) => campus.id === me.campusId)?.hostels ?? []); } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not load the moderation queue"); } finally { setLoading(false); } }, []);
  useEffect(() => { void load(); }, [load]);
  const action = async (url: string, method = "POST", body?: unknown): Promise<void> => { setBusyId(url); setError(""); setMessage(""); try { await apiFetch(url, { method, ...(body ? { body: JSON.stringify(body) } : {}) }); setMessage("Moderation action saved."); await load(); } catch (reason) { setError(reason instanceof Error ? reason.message : "Moderation action failed"); } finally { setBusyId(""); } };
  const updateCurfew = async (id: string, gateCurfewTime: string | null): Promise<void> => { await action(`/api/v1/admin/hostels/${id}`, "PATCH", { gateCurfewTime }); };
  if (loading && !queue) return <LoadingCards count={4} />;
  if (error && !queue) return <ErrorState message={error} retry={() => void load()} />;
  if (!queue) return null;
  const empty = queue.menus.length === 0 && queue.events.length === 0 && queue.flags.length === 0;
  return <div><PageHeader eyebrow="Campus operations" title="Campus admin" description="Review community signals, manage hostel curfews, and close abuse flags. Moderation preserves signal history and reward ledger entries." />
    {message && <div className="mb-4"><SuccessMessage>{message}</SuccessMessage></div>}{error && <div className="mb-4"><ErrorMessage>{error}</ErrorMessage></div>}
    {empty && <div className="mb-5"><EmptyState title="Moderation queue is clear" description="New student menu and event submissions will appear here for review." /></div>}
    <div className="grid gap-5 xl:grid-cols-2"><Card><div className="flex items-center gap-2"><ShieldCheck className="text-brand-orange" /><h2 className="text-lg font-extrabold">Mess menus to review</h2><Pill>{queue.menus.length}</Pill></div>{queue.menus.length === 0 ? <p className="mt-4 text-sm text-slate-500">No menu submissions waiting.</p> : <div className="mt-4 space-y-3">{queue.menus.map((menu) => <div key={menu.id} className="rounded-2xl border border-stone-100 p-4 dark:border-slate-700"><p className="font-extrabold">{menu.hostel.name} · {menu.mealType}</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{menu.date.slice(0, 10)} · {menu.items.join(" · ")}</p><div className="mt-3 flex gap-2"><Button size="sm" disabled={busyId.includes(menu.id)} onClick={() => void action(`/api/v1/admin/mess-menus/${menu.id}/approve`)}><Check size={14} />Approve</Button><Button size="sm" variant="danger" disabled={busyId.includes(menu.id)} onClick={() => void action(`/api/v1/admin/mess-menus/${menu.id}/reject`)}><Trash2 size={14} />Reject & hide</Button></div></div>)}</div>}</Card>
      <Card><div className="flex items-center gap-2"><ShieldCheck className="text-brand-orange" /><h2 className="text-lg font-extrabold">Events to review</h2><Pill>{queue.events.length}</Pill></div>{queue.events.length === 0 ? <p className="mt-4 text-sm text-slate-500">No event submissions waiting.</p> : <div className="mt-4 space-y-3">{queue.events.map((event) => <div key={event.id} className="rounded-2xl border border-stone-100 p-4 dark:border-slate-700"><p className="font-extrabold">{event.title} · {event.type.replaceAll("_", " ")}</p><p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{formatCampusTime(event.startsAt)} · about {event.expectedParticipants} participants</p><div className="mt-3 flex gap-2"><Button size="sm" disabled={busyId.includes(event.id)} onClick={() => void action(`/api/v1/admin/events/${event.id}/approve`)}><Check size={14} />Approve</Button><Button size="sm" variant="danger" disabled={busyId.includes(event.id)} onClick={() => void action(`/api/v1/admin/events/${event.id}/reject`)}><Trash2 size={14} />Reject & hide</Button></div></div>)}</div>}</Card>
      <Card><div className="flex items-center gap-2"><ShieldAlert className="text-rose-600" /><h2 className="text-lg font-extrabold">Abuse flags</h2><Pill className="bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200">{queue.flags.length}</Pill></div>{queue.flags.length === 0 ? <p className="mt-4 text-sm text-slate-500">No open flags.</p> : <div className="mt-4 space-y-3">{queue.flags.map((flag) => <div key={flag.id} className="rounded-2xl border border-rose-100 p-4 dark:border-rose-900"><div className="flex justify-between gap-3"><p className="font-extrabold">{flag.reason}</p><Pill className="bg-rose-50 text-rose-800 dark:bg-rose-950 dark:text-rose-200">{flag.severity}</Pill></div><p className="mt-1 text-sm text-slate-500">{flag.user.name} · {flag.user.email} · {formatCampusTime(flag.createdAt)}</p><div className="mt-3 flex gap-2"><Button size="sm" onClick={() => void action(`/api/v1/admin/fraud/${flag.id}`, "PATCH", { status: "RESOLVED" })}>Resolve</Button><Button size="sm" variant="secondary" onClick={() => void action(`/api/v1/admin/fraud/${flag.id}`, "PATCH", { status: "DISMISSED" })}>Dismiss</Button></div></div>)}</div>}</Card>
      <Card><div className="flex items-center gap-2"><ShieldCheck className="text-brand-orange" /><h2 className="text-lg font-extrabold">Hostel curfew settings</h2></div><div className="mt-4 space-y-3">{hostels.map((hostel) => <HostelCurfew key={hostel.id} hostel={hostel} onSave={updateCurfew} busy={busyId.includes(hostel.id)} />)}</div></Card>
    </div>
  </div>;
}

type QueueHostel = { id: string; name: string; gateCurfewTime: string | null; dropPointLabel: string };
function HostelCurfew({ hostel, onSave, busy }: { hostel: QueueHostel; onSave: (id: string, time: string | null) => Promise<void>; busy: boolean }) {
  const [time, setTime] = useState(hostel.gateCurfewTime ?? "");
  useEffect(() => { setTime(hostel.gateCurfewTime ?? ""); }, [hostel.gateCurfewTime]);
  return <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-stone-50 p-3 dark:bg-slate-800"><div><p className="font-bold">{hostel.name}</p><p className="text-xs text-slate-500">{hostel.dropPointLabel}</p></div><div className="flex gap-2"><input aria-label={`${hostel.name} curfew time`} type="time" value={time} onChange={(event) => setTime(event.target.value)} className="h-9 rounded-lg border border-stone-200 bg-white px-2 text-sm dark:border-slate-700 dark:bg-slate-950" /><Button size="sm" variant="secondary" disabled={busy} onClick={() => void onSave(hostel.id, time || null)}>Save</Button></div></div>;
}

export default function AdminPage() { return <AppShell roles={["CAMPUS_ADMIN"]}><AdminContent /></AppShell>; }

