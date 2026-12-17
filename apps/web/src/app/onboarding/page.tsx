"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { apiFetch } from "@/lib/client-api";
import { Button, Card, FieldLabel } from "@/components/ui";

interface CampusChoice { id: string; name: string; city: string; hostels: { id: string; name: string; gateCurfewTime: string | null }[] }

export default function OnboardingPage() {
  const router = useRouter();
  const [campuses, setCampuses] = useState<CampusChoice[]>([]);
  const [campusId, setCampusId] = useState("");
  const [hostelId, setHostelId] = useState("");
  const [consent, setConsent] = useState(false);
  const [vegOnly, setVegOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([apiFetch<CampusChoice[]>("/api/v1/campuses"), apiFetch<{ campusId: string; hostelId: string | null }>("/api/v1/me")]).then(([items, user]) => {
      if (!active) return;
      setCampuses(items);
      setCampusId(user.campusId);
      setHostelId(user.hostelId ?? "");
    }).catch((reason: unknown) => {
      if (!active) return;
      if (reason instanceof Error && "status" in reason && reason.status === 401) router.replace("/login");
      else setError(reason instanceof Error ? reason.message : "Could not load onboarding");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [router]);

  const hostels = campuses.find((campus) => campus.id === campusId)?.hostels ?? [];
  const save = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault(); setSaving(true); setError("");
    try {
      await apiFetch("/api/v1/me", { method: "PATCH", body: JSON.stringify({ campusId, hostelId, consentSignals: consent, preferences: { vegOnly, cuisines: [], quietHoursStart: "22:00", quietHoursEnd: "08:00" } }) });
      router.replace("/home");
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not save your campus settings"); }
    finally { setSaving(false); }
  };

  if (loading) return <main className="min-h-screen bg-[#fffdfb] p-6 dark:bg-slate-950"><div className="mx-auto max-w-2xl animate-pulse space-y-4"><div className="h-10 w-1/3 rounded-xl bg-stone-100 dark:bg-slate-800" /><div className="h-72 rounded-3xl bg-stone-100 dark:bg-slate-800" /></div></main>;
  return <main className="min-h-screen bg-[#fff8f2] px-4 py-10 dark:bg-slate-950"><div className="mx-auto max-w-2xl"><div className="mb-8 flex items-center gap-2 font-extrabold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-orange-primary text-brand-charcoal">S</span>Campus Share</div><p className="text-sm font-bold uppercase tracking-[.16em] text-brand-orange">Your campus, your choice</p><h1 className="mt-3 text-4xl font-black tracking-tight">Make this feel like your hostel.</h1><p className="mt-3 max-w-xl leading-7 text-slate-600 dark:text-slate-300">Pick your drop point and choose whether you want to contribute campus signals. You can change your choices any time.</p>
    <Card className="mt-7 p-6 sm:p-8 dark:bg-slate-900"><form onSubmit={save} className="space-y-6"><div><FieldLabel htmlFor="campus">Campus</FieldLabel><select id="campus" required value={campusId} onChange={(event) => { setCampusId(event.target.value); setHostelId(""); }} className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">{campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name} · {campus.city}</option>)}</select></div><div><FieldLabel htmlFor="hostel">Hostel or block</FieldLabel><select id="hostel" required value={hostelId} onChange={(event) => setHostelId(event.target.value)} className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"><option value="">Choose a hostel</option>{hostels.map((hostel) => <option key={hostel.id} value={hostel.id}>{hostel.name}{hostel.gateCurfewTime ? ` · Curfew ${hostel.gateCurfewTime}` : ""}</option>)}</select></div><label className="flex gap-3 rounded-2xl border border-stone-100 p-4 dark:border-slate-700"><input type="checkbox" checked={vegOnly} onChange={(event) => setVegOnly(event.target.checked)} className="mt-1 h-4 w-4 accent-[#FC8019]" /><span><b className="block text-sm">Show vegetarian food first</b><span className="mt-1 block text-sm text-slate-500">Used only to order and filter menu suggestions.</span></span></label><label className="flex gap-3 rounded-2xl bg-orange-50 p-4 dark:bg-slate-800"><input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 h-4 w-4 accent-[#FC8019]" /><span><b className="block text-sm">Opt in to campus signals (optional)</b><span className="mt-1 block text-sm leading-5 text-slate-600 dark:text-slate-300">Let me submit and verify hostel mess menus and campus events. Approved contributions can earn points. My precise location is never collected. I can switch this off in Settings.</span></span></label><Button size="lg" disabled={saving || !hostelId} className="w-full">{saving ? "Saving your choices…" : "Continue to hostel pulse"}</Button></form>{error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}</Card></div></main>;
}

