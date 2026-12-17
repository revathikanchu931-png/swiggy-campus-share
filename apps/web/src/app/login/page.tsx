"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, ShieldCheck } from "lucide-react";
import { apiFetch, ClientApiError } from "@/lib/client-api";
import { Button, Card, FieldLabel, TextInput } from "@/components/ui";

interface CampusChoice { id: string; name: string; city: string }
type OtpStep = "request" | "verify";

export default function LoginPage() {
  const router = useRouter();
  const [campuses, setCampuses] = useState<CampusChoice[]>([]);
  const [campusId, setCampusId] = useState("");
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<OtpStep>("request");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => { apiFetch<CampusChoice[]>("/api/v1/campuses").then((items) => { setCampuses(items); setCampusId(items[0]?.id ?? ""); }).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load participating campuses")); }, []);

  const requestCode = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault(); setLoading(true); setError(""); setMessage("");
    try {
      const result = await apiFetch<{ sent: boolean; campus: { name: string }; developmentOtp?: string }>("/api/v1/auth/request-otp", { method: "POST", body: JSON.stringify({ email, name, campusId }) });
      setStep("verify");
      setMessage(result.developmentOtp ? `Development code: ${result.developmentOtp}. This appears only in local demo mode.` : `We sent a sign-in code to ${email}.`);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Could not send a sign-in code"); }
    finally { setLoading(false); }
  };
  const verifyCode = async (event: React.FormEvent): Promise<void> => {
    event.preventDefault(); setLoading(true); setError("");
    try {
      const result = await apiFetch<{ needsOnboarding: boolean }>("/api/v1/auth/verify-otp", { method: "POST", body: JSON.stringify({ email, campusId, code }) });
      router.replace(result.needsOnboarding ? "/onboarding" : "/home");
    } catch (reason) { setError(reason instanceof ClientApiError ? reason.message : "Could not verify your code"); }
    finally { setLoading(false); }
  };

  return <main className="grid min-h-screen bg-[#fff8f2] px-4 py-8 dark:bg-slate-950 lg:grid-cols-[1fr_.85fr] lg:px-10">
    <section className="mx-auto flex w-full max-w-xl flex-col justify-center py-8 lg:py-14"><Link href="/" className="mb-12 flex w-fit items-center gap-2 font-extrabold"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-orange-primary text-brand-charcoal">S</span>Campus Share</Link><div className="mb-4 inline-flex w-fit items-center gap-2 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-600"><ShieldCheck size={15} className="text-brand-green" />Verified campus email</div><h1 className="text-4xl font-black tracking-tight sm:text-5xl">Welcome to your campus table.</h1><p className="mt-4 max-w-lg text-lg leading-7 text-slate-600 dark:text-slate-300">Sign in with your college email to join hostel carts, share campus signals, and track your savings.</p>
      <Card className="mt-8 p-6 sm:p-8 dark:bg-slate-900">
        {step === "request" ? <form onSubmit={requestCode} className="space-y-5"><div><FieldLabel htmlFor="campus">Campus</FieldLabel><select id="campus" required value={campusId} onChange={(event) => setCampusId(event.target.value)} className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">{campuses.map((campus) => <option key={campus.id} value={campus.id}>{campus.name} · {campus.city}</option>)}</select></div><div><FieldLabel htmlFor="name">Your name</FieldLabel><TextInput id="name" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Aarav Shah" required /></div><div><FieldLabel htmlFor="email">College email</FieldLabel><TextInput id="email" type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@college.edu" required /></div><Button className="w-full" size="lg" disabled={loading || campuses.length === 0}>{loading ? "Sending code…" : "Continue with email"}<ArrowRight size={17} /></Button></form> : <form onSubmit={verifyCode} className="space-y-5"><button type="button" onClick={() => { setStep("request"); setCode(""); setError(""); }} className="inline-flex items-center gap-1 text-sm font-semibold text-slate-600 hover:text-brand-orange"><ArrowLeft size={15} />Change email</button><div><FieldLabel htmlFor="code">Six-digit code</FieldLabel><TextInput id="code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6} autoComplete="one-time-code" value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ""))} placeholder="123456" required /></div><Button className="w-full" size="lg" disabled={loading || code.length !== 6}>{loading ? "Verifying…" : "Verify and sign in"}<ArrowRight size={17} /></Button></form>}
        {message && <p role="status" aria-live="polite" className="mt-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{message}</p>}{error && <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-800 dark:bg-rose-950 dark:text-rose-200">{error}</p>}
        <p className="mt-6 text-xs leading-5 text-slate-500">Campus signals are optional. Your hostel and preferences are used to personalize shared-cart suggestions.</p>
      </Card><Link href="/" className="mt-6 w-fit text-sm font-semibold text-slate-500 hover:text-brand-orange">← Back to Campus Share</Link></section>
    <aside className="hidden items-center justify-center rounded-[2rem] bg-gradient-to-br from-orange-100 via-amber-50 to-rose-100 p-10 lg:flex"><div className="max-w-md rounded-[2rem] bg-white p-8 shadow-2xl shadow-orange-900/10"><span className="text-5xl">🍱</span><p className="mt-8 text-sm font-bold uppercase tracking-[.16em] text-brand-orange">One cart. One drop point.</p><h2 className="mt-3 text-3xl font-black">A little more campus in every meal.</h2><p className="mt-4 leading-7 text-slate-600">Bring your block together when the mess menu dips or everyone gets hungry before curfew.</p></div></aside>
  </main>;
}

