import { AlertCircle, RefreshCw } from "lucide-react";
import { Button, Card, Pill } from "./ui";

export function PageHeader({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="mb-7 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div>{eyebrow && <p className="text-xs font-black uppercase tracking-[.16em] text-brand-orange">{eyebrow}</p>}<h1 className="mt-1 text-3xl font-black tracking-tight sm:text-4xl">{title}</h1>{description && <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300 sm:text-base">{description}</p>}</div>{action}</div>;
}

export function MetricCard({ label, value, detail, icon }: { label: string; value: string; detail?: string; icon?: React.ReactNode }) {
  return <Card className="p-4 sm:p-5"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wide text-slate-500">{label}</p><p className="mt-2 text-2xl font-black tracking-tight">{value}</p>{detail && <p className="mt-1 text-xs text-slate-500">{detail}</p>}</div>{icon && <span className="grid h-10 w-10 place-items-center rounded-2xl bg-orange-50 text-brand-orange dark:bg-orange-950">{icon}</span>}</div></Card>;
}

export function LoadingCards({ count = 3 }: { count?: number }) {
  return <div aria-label="Loading" className="grid animate-pulse gap-4 md:grid-cols-2 xl:grid-cols-3">{Array.from({ length: count }, (_, index) => <div key={index} className="h-44 rounded-3xl bg-stone-100 dark:bg-slate-800" />)}</div>;
}

export function ErrorState({ message, retry }: { message: string; retry: () => void }) {
  return <Card role="alert" className="border-rose-200 bg-rose-50 p-6 dark:border-rose-900 dark:bg-rose-950/40"><div className="flex items-start gap-3"><AlertCircle className="mt-0.5 shrink-0 text-rose-700 dark:text-rose-300" /><div className="flex-1"><h2 className="font-extrabold text-rose-900 dark:text-rose-100">Could not load this view</h2><p className="mt-1 text-sm text-rose-800 dark:text-rose-200">{message}</p><Button className="mt-4" variant="secondary" size="sm" onClick={retry}><RefreshCw size={15} />Try again</Button></div></div></Card>;
}

export function EmptyState({ title, description, action }: { title: string; description: string; action?: React.ReactNode }) {
  return <Card className="border-dashed bg-stone-50/70 p-8 text-center shadow-none dark:bg-slate-900/60"><Pill>Nothing here yet</Pill><h2 className="mt-4 text-xl font-extrabold">{title}</h2><p className="mx-auto mt-2 max-w-lg text-sm leading-6 text-slate-600 dark:text-slate-300">{description}</p>{action && <div className="mt-5 flex justify-center">{action}</div>}</Card>;
}

export function ErrorMessage({ children }: { children: React.ReactNode }) {
  return <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800 dark:bg-rose-950 dark:text-rose-200">{children}</p>;
}

export function SuccessMessage({ children }: { children: React.ReactNode }) {
  return <p role="status" aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800 dark:bg-emerald-950 dark:text-emerald-200">{children}</p>;
}

