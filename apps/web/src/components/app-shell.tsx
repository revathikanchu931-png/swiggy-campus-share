"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CalendarDays, ChevronDown, CircleHelp, Home, LogOut, Menu, Moon, ShoppingBag, SlidersHorizontal, Sparkles, Store, Utensils, UsersRound, Wallet, X } from "lucide-react";
import type { SessionUser } from "@/lib/auth";
import { apiFetch } from "@/lib/client-api";
import { Button, cn } from "./ui";

const mainLinks = [
  { href: "/home", label: "Hostel pulse", icon: Home },
  { href: "/browse", label: "Browse food", icon: Utensils },
  { href: "/mess-menu", label: "Mess menu hub", icon: Sparkles },
  { href: "/calendar", label: "Campus calendar", icon: CalendarDays },
  { href: "/rewards", label: "Student rewards", icon: Wallet },
  { href: "/orders", label: "Orders", icon: ShoppingBag },
  { href: "/settings", label: "Settings", icon: SlidersHorizontal },
];

export function AppShell({ children, roles }: { children: React.ReactNode; roles?: readonly SessionUser["role"][] }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [dark, setDark] = useState(false);

  useEffect(() => {
    const savedTheme = localStorage.getItem("campus-theme");
    const preferDark = savedTheme === "dark" || (savedTheme === null && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setDark(preferDark);
    document.documentElement.classList.toggle("dark", preferDark);
    apiFetch<SessionUser>("/api/v1/me").then((value) => {
      setUser(value);
      setOffline(false);
      if (!value.hostelId && pathname !== "/onboarding") router.replace("/onboarding");
      if (roles && !roles.includes(value.role)) router.replace("/home");
    }).catch((error: unknown) => {
      if (error instanceof Error && "status" in error && error.status === 401) router.replace("/login");
      else setOffline(true);
    }).finally(() => setLoading(false));
  }, [pathname, router, roles]);

  const toggleTheme = (): void => {
    const next = !dark;
    setDark(next);
    document.documentElement.classList.toggle("dark", next);
    localStorage.setItem("campus-theme", next ? "dark" : "light");
  };
  const logout = async (): Promise<void> => {
    try { await apiFetch<{ loggedOut: boolean }>("/api/v1/auth/logout", { method: "POST" }); } catch { /* Local navigation still clears the current view. */ }
    router.replace("/login");
  };

  if (loading) return <main className="min-h-screen bg-[#fffdfb] p-6 dark:bg-slate-950"><div className="mx-auto max-w-6xl animate-pulse space-y-5"><div className="h-14 rounded-2xl bg-stone-100 dark:bg-slate-800" /><div className="h-36 rounded-3xl bg-stone-100 dark:bg-slate-800" /><div className="grid gap-4 md:grid-cols-3"><div className="h-48 rounded-3xl bg-stone-100 dark:bg-slate-800" /><div className="h-48 rounded-3xl bg-stone-100 dark:bg-slate-800" /><div className="h-48 rounded-3xl bg-stone-100 dark:bg-slate-800" /></div></div></main>;
  if (offline && !user) return <main className="grid min-h-screen place-items-center bg-[#fffdfb] p-6 dark:bg-slate-950"><div role="alert" className="max-w-md rounded-3xl border border-rose-200 bg-white p-8 text-center dark:border-rose-900 dark:bg-slate-900"><CircleHelp className="mx-auto text-rose-500" /><h1 className="mt-4 text-xl font-extrabold">Campus Share is offline</h1><p className="mt-2 text-slate-600 dark:text-slate-300">Reconnect to your network, then reload this page.</p><Button className="mt-5" onClick={() => window.location.reload()}>Try again</Button></div></main>;

  const links = user?.role === "STUDENT"
    ? mainLinks
    : user?.role === "CAMPUS_ADMIN"
      ? [{ href: "/home", label: "Campus pulse", icon: Home }, { href: "/admin", label: "Campus admin", icon: UsersRound }, { href: "/calendar", label: "Campus calendar", icon: CalendarDays }, { href: "/settings", label: "Settings", icon: SlidersHorizontal }]
      : user?.role === "RESTAURANT"
        ? [{ href: "/restaurant", label: "Restaurant portal", icon: Store }, { href: "/settings", label: "Settings", icon: SlidersHorizontal }]
        : [{ href: "/ops", label: "Swiggy Ops", icon: SlidersHorizontal }, { href: "/settings", label: "Settings", icon: SlidersHorizontal }];
  return (
    <div className="min-h-screen bg-[#fffdfb] text-brand-charcoal dark:bg-slate-950 dark:text-slate-100">
      <header className="sticky top-0 z-30 border-b border-stone-100 bg-white/95 backdrop-blur dark:border-slate-800 dark:bg-slate-950/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:px-7">
          <button className="grid h-10 w-10 place-items-center rounded-xl hover:bg-stone-100 md:hidden" aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"} onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
          <Link className="flex items-center gap-2 font-extrabold tracking-tight" href="/home"><span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-orange-primary font-black text-white">S</span><span>Campus Share</span></Link>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="quiet" size="sm" aria-label={dark ? "Switch to light mode" : "Switch to dark mode"} onClick={toggleTheme}><Moon size={16} /><span className="hidden sm:inline">{dark ? "Dark" : "Light"}</span></Button>
            <details className="relative"><summary className="flex cursor-pointer list-none items-center gap-2 rounded-full border border-stone-200 px-3 py-2 text-sm font-semibold hover:bg-stone-50 dark:border-slate-700 dark:hover:bg-slate-900"><span className="grid h-7 w-7 place-items-center rounded-full bg-orange-100 text-xs font-black text-orange-800">{user?.name.slice(0, 1).toUpperCase() ?? "S"}</span><span className="hidden max-w-28 truncate sm:inline">{user?.name ?? "Student"}</span><ChevronDown size={14} /></summary><div className="absolute right-0 mt-2 w-48 rounded-2xl border border-stone-100 bg-white p-2 shadow-card dark:border-slate-700 dark:bg-slate-900"><Link href="/settings" className="block rounded-xl px-3 py-2 text-sm hover:bg-stone-50 dark:hover:bg-slate-800">Profile & settings</Link><button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-sm hover:bg-stone-50 dark:hover:bg-slate-800" onClick={logout}><LogOut size={15} />Log out</button></div></details>
          </div>
        </div>
      </header>
      {offline && <div role="status" className="bg-amber-50 px-4 py-2 text-center text-sm text-amber-900 dark:bg-amber-950 dark:text-amber-100">You appear to be offline. Changes may not sync until you reconnect.</div>}
      <div className="mx-auto flex max-w-7xl">
        <aside className={cn("fixed inset-x-0 top-16 z-20 border-b border-stone-100 bg-white p-3 md:sticky md:top-16 md:block md:h-[calc(100vh-4rem)] md:w-60 md:shrink-0 md:border-b-0 md:border-r md:bg-transparent md:p-5 dark:border-slate-800 dark:bg-slate-950", menuOpen ? "block" : "hidden md:block")}>
          <nav aria-label="Main navigation" className="space-y-1">{links.map(({ href, label, icon: Icon }) => <Link key={href} href={href} onClick={() => setMenuOpen(false)} aria-current={pathname === href || pathname.startsWith(`${href}/`) ? "page" : undefined} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition", pathname === href || pathname.startsWith(`${href}/`) ? "bg-orange-50 text-orange-800 dark:bg-orange-950 dark:text-orange-200" : "text-slate-600 hover:bg-stone-50 dark:text-slate-300 dark:hover:bg-slate-900")}><Icon size={18} aria-hidden="true" />{label}</Link>)}</nav>
          <div className="mt-7 rounded-2xl bg-orange-50 p-4 dark:bg-slate-900"><p className="text-xs font-bold uppercase tracking-wider text-orange-800 dark:text-orange-200">Campus signals</p><p className="mt-2 text-sm leading-5 text-slate-600 dark:text-slate-300">Menus and events are shared only when you opt in.</p><Link href="/mess-menu" className="mt-3 inline-flex text-sm font-bold text-brand-orange">Add a signal <span aria-hidden="true">→</span></Link></div>
        </aside>
        <main className="min-w-0 flex-1 px-4 py-6 sm:px-7 sm:py-8">{children}</main>
      </div>
    </div>
  );
}

