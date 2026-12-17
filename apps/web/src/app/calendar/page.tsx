"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, Send } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, FieldLabel, Pill, TextInput } from "@/components/ui";
import { EmptyState, ErrorMessage, ErrorState, LoadingCards, PageHeader, SuccessMessage } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatCampusTime } from "@/lib/format";

interface CampusEvent { id: string; type: string; title: string; startsAt: string; endsAt: string; expectedParticipants: number; source: string; status: string }

function indiaLocalInputToUtc(value: string): string { return new Date(`${value}:00+05:30`).toISOString(); }

function CampusCalendarContent() {
  const [events, setEvents] = useState<CampusEvent[]>([]);
  const [type, setType] = useState("EXAM");
  const [title, setTitle] = useState("");
  const [startsAt, setStartsAt] = useState("");
  const [endsAt, setEndsAt] = useState("");
  const [expectedParticipants, setExpectedParticipants] = useState(100);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const load = useCallback(() => { setLoading(true); setError(""); apiFetch<CampusEvent[]>("/api/v1/events").then(setEvents).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load the campus calendar")).finally(() => setLoading(false)); }, []);
  useEffect(() => { load(); }, [load]);
  const submit = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const result = await apiFetch<{ title: string }>("/api/v1/events", { method: "POST", body: JSON.stringify({ type, title, startsAt: indiaLocalInputToUtc(startsAt), endsAt: indiaLocalInputToUtc(endsAt), expectedParticipants }) }); setMessage(`${result.title} is in the moderation queue. Verified events can inform demand forecasts.`); setTitle(""); await load(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Could not submit this event"); }
    finally { setBusy(false); }
  };

  return <div><PageHeader eyebrow="Exams · clubs · festivals · curfews" title="Campus calendar" description="Official and community verified events help forecast hostel demand. Student submissions are reviewed by your campus admin before they affect forecasts." />
    {message && <div className="mb-4"><SuccessMessage>{message}</SuccessMessage></div>}{error && <div className="mb-4"><ErrorMessage>{error}</ErrorMessage></div>}
    <div className="grid gap-5 xl:grid-cols-[.85fr_1.15fr]"><Card className="h-fit"><div className="flex items-center gap-2 text-brand-orange"><CalendarDays size={18} /><h2 className="text-lg font-extrabold">Add a campus signal</h2></div><form onSubmit={(event) => void submit(event)} className="mt-5 space-y-4"><div><FieldLabel htmlFor="event-type">Event type</FieldLabel><select id="event-type" value={type} onChange={(event) => setType(event.target.value)} className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="EXAM">Exam</option><option value="CLUB_EVENT">Club event</option><option value="FEST">Festival</option><option value="CURFEW">Curfew</option></select></div><div><FieldLabel htmlFor="event-title">Event name</FieldLabel><TextInput id="event-title" required minLength={4} maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. End semester exams" /></div><div className="grid gap-3 sm:grid-cols-2"><div><FieldLabel htmlFor="event-start">Starts (India time)</FieldLabel><TextInput id="event-start" type="datetime-local" required value={startsAt} onChange={(event) => setStartsAt(event.target.value)} /></div><div><FieldLabel htmlFor="event-end">Ends (India time)</FieldLabel><TextInput id="event-end" type="datetime-local" required value={endsAt} onChange={(event) => setEndsAt(event.target.value)} /></div></div><div><FieldLabel htmlFor="event-count">Expected participants</FieldLabel><TextInput id="event-count" type="number" min={0} max={100000} value={expectedParticipants} onChange={(event) => setExpectedParticipants(Number(event.target.value))} /></div><Button className="w-full" disabled={busy}><Send size={15} />Submit for review</Button></form><p className="mt-4 text-xs leading-5 text-slate-500">Opt in to campus signals under Settings before contributing. Your location is not collected.</p></Card>
      <div>{loading && events.length === 0 ? <LoadingCards count={3} /> : error && events.length === 0 ? <ErrorState message={error} retry={load} /> : events.length === 0 ? <EmptyState title="No upcoming events" description="Verified exams, club events, festivals, and curfews will be listed here." /> : <div className="space-y-3">{events.map((event) => <Card key={event.id} className="flex flex-col gap-3 sm:flex-row sm:items-center"><span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-orange-50 text-brand-orange dark:bg-orange-950"><CalendarDays size={20} /></span><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-extrabold">{event.title}</h3><Pill className={event.status === "VERIFIED" ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200" : "bg-amber-50 text-amber-800 dark:bg-amber-950 dark:text-amber-100"}>{event.status}</Pill><Pill>{event.type.replaceAll("_", " ")}</Pill></div><p className="mt-1 text-sm text-slate-500">{formatCampusTime(event.startsAt)} – {formatCampusTime(event.endsAt)}</p></div><div className="text-sm font-bold text-brand-orange">~{event.expectedParticipants} expected</div></Card>)}</div>}</div></div>
  </div>;
}

export default function CalendarPage() { return <AppShell><CampusCalendarContent /></AppShell>; }

