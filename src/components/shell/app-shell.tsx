"use client";

import { AnimatePresence, motion } from "framer-motion";
import { BedDouble, CalendarDays, FlaskConical, LayoutDashboard, Lock, Menu, ShieldAlert, SprayCan, Wrench, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Dialog as DialogPrimitive } from "radix-ui";
import * as React from "react";
import { LoadingScreen } from "@/components/brand";
import { BookingOverlays } from "@/components/bookings/booking-overlays";
import { Button } from "@/components/ui/button";
import { ConfirmHost } from "@/components/ui/confirm";
import { EmptyState } from "@/components/ui/display";
import { errorText } from "@/lib/data/adapter";
import { LocalAdapter } from "@/lib/data/local-adapter";
import { SupabaseAdapter } from "@/lib/data/supabase-adapter";
import { can, hasFeature, planFor } from "@/lib/permissions";
import { getSupabase, isDemoBrowser } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { initApp, useApp } from "@/store/app";
import { useLang, useRole, useT } from "@/store/hooks";
import { useUi } from "@/store/ui";
import { navFor } from "./nav";
import { SearchPalette } from "./search";
import { Sidebar, SidebarBody } from "./sidebar";
import { leaveApp, Topbar } from "./topbar";

/** Decide which account to open (signed-in Supabase user, or the demo) and load it. */
function useSession() {
  const router = useRouter();
  const status = useApp((s) => s.status);
  const started = React.useRef(false);

  React.useEffect(() => {
    if (started.current || useApp.getState().status === "ready") return;
    started.current = true;
    (async () => {
      const supabase = getSupabase();
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (data.session) return initApp(new SupabaseAdapter(supabase));
      }
      if (isDemoBrowser()) return initApp(new LocalAdapter());
      router.replace("/login");
    })().catch(() => {
      /* status is "error"; the screen below offers a retry */
    });
  }, [router]);

  // A sign-out in another tab ends this one too.
  React.useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" && useApp.getState().mode === "supabase" && useApp.getState().status === "ready") {
        // A full reload on purpose: it drops every in-memory record of the account.
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination
        window.location.assign("/login");
      }
    });
    return () => data.subscription.unsubscribe();
  }, []);

  return status;
}

function DemoBanner() {
  const t = useT();
  const isDemo = useApp((s) => s.mode === "demo");
  const viewAs = useUi((s) => s.viewAs);
  if (!isDemo) return null;
  return (
    <div className="no-print flex items-center justify-center gap-2 bg-navy-900 px-4 py-1.5 text-center text-xs text-white/85">
      <FlaskConical className="size-3.5 shrink-0 text-[#9db6ff]" />
      <span>
        <strong className="font-semibold text-white">{t("Demo account", "Akaun demo")}</strong>
        <span className="hidden sm:inline">
          {" — "}
          {t(
            "sample data for Azren Hospitality Group, stored only in this browser.",
            "data contoh untuk Azren Hospitality Group, disimpan dalam pelayar ini sahaja.",
          )}
        </span>
        {viewAs && (
          <button type="button" onClick={() => useUi.setState({ viewAs: null })} className="ml-2 underline decoration-white/40 underline-offset-2 hover:text-white">
            {t("Stop role preview", "Henti pratonton peranan")}
          </button>
        )}
      </span>
    </div>
  );
}

function MobileDrawer() {
  const open = useUi((s) => s.mobileNavOpen);
  const t = useT();
  const close = () => useUi.setState({ mobileNavOpen: false });
  return (
    <DialogPrimitive.Root open={open} onOpenChange={(o) => useUi.setState({ mobileNavOpen: o })}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-navy-950/50 backdrop-blur-[2px] duration-300 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 lg:hidden" />
        <DialogPrimitive.Content className="fixed inset-y-0 left-0 z-50 w-[82vw] max-w-[300px] bg-[linear-gradient(180deg,#172b4d_0%,#10203d_100%)] shadow-[var(--shadow-pop)] outline-none duration-300 ease-[var(--ease-smooth)] data-[state=open]:animate-in data-[state=open]:slide-in-from-left data-[state=closed]:animate-out data-[state=closed]:slide-out-to-left lg:hidden">
          <DialogPrimitive.Title className="sr-only">{t("Menu", "Menu")}</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">{t("Main navigation", "Navigasi utama")}</DialogPrimitive.Description>
          <DialogPrimitive.Close
            aria-label={t("Close menu", "Tutup menu")}
            className="absolute right-3 top-3.5 z-10 flex size-9 items-center justify-center rounded-[10px] text-white/70 hover:bg-white/10 hover:text-white"
          >
            <X className="size-5" />
          </DialogPrimitive.Close>
          <SidebarBody onNavigate={close} />
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function BottomNav() {
  const t = useT();
  const role = useRole();
  const pathname = usePathname();
  const items =
    role === "cleaner"
      ? [
          { href: "/housekeeping", icon: SprayCan, en: "Tasks", ms: "Tugasan" },
          { href: "/maintenance", icon: Wrench, en: "Issues", ms: "Isu" },
        ]
      : [
          { href: "/overview", icon: LayoutDashboard, en: "Overview", ms: "Ringkasan" },
          { href: "/bookings", icon: BedDouble, en: "Bookings", ms: "Tempahan" },
          { href: "/calendar", icon: CalendarDays, en: "Calendar", ms: "Kalendar" },
          { href: "/housekeeping", icon: SprayCan, en: "Cleaning", ms: "Cuci" },
        ];
  return (
    <nav
      aria-label={t("Quick navigation", "Navigasi pantas")}
      className="no-print bg-surface/95 backdrop-blur-xl pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line lg:hidden"
    >
      <div className="mx-auto flex h-16 max-w-lg items-stretch justify-around px-2">
        {items.map((item) => {
          const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                active ? "text-royal" : "text-muted",
              )}
            >
              {active && <motion.span layoutId="bottom-nav" className="absolute top-0 h-0.5 w-10 rounded-full bg-royal" />}
              <item.icon className={cn("size-5 transition-transform duration-300", active && "scale-110")} strokeWidth={active ? 2.2 : 1.9} />
              {t(item.en, item.ms)}
            </Link>
          );
        })}
        <button
          type="button"
          onClick={() => useUi.setState({ mobileNavOpen: true })}
          className="flex flex-1 flex-col items-center justify-center gap-1 text-[11px] font-medium text-muted"
        >
          <Menu className="size-5" strokeWidth={1.9} />
          {t("More", "Lagi")}
        </button>
      </div>
    </nav>
  );
}

/** Blocks a page the current role may not open, or that the plan does not include. */
function AccessGuard({ children }: { children: React.ReactNode }) {
  const t = useT();
  const role = useRole();
  const pathname = usePathname();
  const plan = useApp((s) => s.business?.plan ?? "free");
  const item = navFor(pathname);

  if (item?.permission && !can(role, item.permission)) {
    return (
      <div className="card mx-auto mt-10 max-w-lg">
        <EmptyState
          icon={ShieldAlert}
          title={t("You don't have access to this page", "Anda tiada akses ke halaman ini")}
          description={t(
            "Your role doesn't include this area. Ask the account owner if you need it.",
            "Peranan anda tidak merangkumi bahagian ini. Hubungi pemilik akaun jika perlu.",
          )}
          action={
            <Button asChild variant="secondary">
              <Link href={role === "cleaner" ? "/housekeeping" : "/overview"}>{t("Go back", "Kembali")}</Link>
            </Button>
          }
        />
      </div>
    );
  }
  if (item?.feature && !hasFeature(plan, item.feature)) {
    const needed = planFor(item.feature);
    return (
      <div className="card mx-auto mt-10 max-w-lg">
        <EmptyState
          icon={Lock}
          title={t(`${item.en} is part of the ${needed.name} plan`, `${item.ms} termasuk dalam pelan ${needed.name}`)}
          description={t(
            `Upgrade to ${needed.name} (RM ${needed.price.toFixed(2)} a month) to use this feature. Your existing records are kept.`,
            `Naik taraf ke ${needed.name} (RM ${needed.price.toFixed(2)} sebulan) untuk menggunakan ciri ini. Rekod sedia ada anda dikekalkan.`,
          )}
          action={
            <Button asChild>
              <Link href="/settings?tab=subscription">{t("View plans", "Lihat pelan")}</Link>
            </Button>
          }
        />
      </div>
    );
  }
  return <>{children}</>;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const status = useSession();
  const t = useT();
  const lang = useLang();
  const error = useApp((s) => s.error);
  const collapsed = useUi((s) => s.sidebarCollapsed);
  // Keep the branded loader on screen long enough for its animation to read.
  const [minElapsed, setMinElapsed] = React.useState(false);
  React.useEffect(() => {
    const id = window.setTimeout(() => setMinElapsed(true), 1500);
    return () => window.clearTimeout(id);
  }, []);
  const ready = status === "ready" && minElapsed;

  if (status === "error") {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-md">
          <EmptyState
            icon={ShieldAlert}
            title={t("We couldn't load your account", "Akaun anda tidak dapat dimuatkan")}
            description={errorText(error, lang)}
            action={
              <div className="flex gap-2">
                <Button onClick={() => window.location.reload()}>{t("Try again", "Cuba lagi")}</Button>
                <Button variant="secondary" onClick={() => void leaveApp()}>
                  {t("Sign out", "Log keluar")}
                </Button>
              </div>
            }
          />
        </div>
      </div>
    );
  }

  return (
    <>
      <AnimatePresence>
        {!ready && (
          <motion.div key="loader" exit={{ opacity: 0 }} transition={{ duration: 0.35 }}>
            <LoadingScreen label={t("Preparing your workspace…", "Menyediakan ruang kerja anda…")} />
          </motion.div>
        )}
      </AnimatePresence>
      {ready && (
        <div className="min-h-screen">
          <Sidebar />
          <MobileDrawer />
          <div className={cn("flex min-h-screen flex-col transition-[padding] duration-300 ease-[var(--ease-smooth)]", collapsed ? "lg:pl-[76px]" : "lg:pl-64")}>
            <DemoBanner />
            <Topbar />
            <main className="mx-auto w-full max-w-[1440px] flex-1 px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
              <AccessGuard>{children}</AccessGuard>
            </main>
          </div>
          <BottomNav />
          <SearchPalette />
          <BookingOverlays />
          <ConfirmHost />
        </div>
      )}
    </>
  );
}
