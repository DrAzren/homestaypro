"use client";

import { motion } from "framer-motion";
import { ArrowRight, BedDouble, CalendarCheck, Info, MailCheck, PlayCircle, TrendingUp } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";
import { Logo } from "@/components/brand";
import { LanguageSwitch } from "@/components/shell/topbar";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/form";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { getSupabase, setDemoBrowser } from "@/lib/supabase/client";
import { useT } from "@/store/hooks";

const EASE = [0.4, 0, 0.2, 1] as const;

function authMessage(message: string, t: ReturnType<typeof useT>): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return t("Incorrect e-mail or password.", "E-mel atau kata laluan tidak betul.");
  if (m.includes("already registered")) return t("An account with this e-mail already exists. Sign in instead.", "Akaun dengan e-mel ini sudah wujud. Sila log masuk.");
  if (m.includes("email not confirmed")) return t("Please confirm your e-mail address first — check your inbox.", "Sila sahkan alamat e-mel anda dahulu — semak peti masuk anda.");
  if (m.includes("rate limit")) return t("Too many attempts. Please wait a moment and try again.", "Terlalu banyak cubaan. Sila tunggu sebentar dan cuba lagi.");
  return message;
}

export function AuthScreen({ mode }: { mode: "login" | "signup" }) {
  const t = useT();
  const router = useRouter();
  const [fullName, setFullName] = React.useState("");
  const [businessName, setBusinessName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [formError, setFormError] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [demoBusy, setDemoBusy] = React.useState(false);
  const [confirmSent, setConfirmSent] = React.useState(false);
  const signup = mode === "signup";

  // Already signed in? Go straight to the app.
  React.useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) return;
    void supabase.auth.getSession().then(({ data }) => {
      if (data.session) router.replace("/overview");
    });
  }, [router]);

  const enterDemo = () => {
    setDemoBusy(true);
    setDemoBrowser(true);
    router.push("/overview");
  };

  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault();
    setFormError("");
    const e: Record<string, string> = {};
    if (signup && fullName.trim().length < 2) e.fullName = t("Enter your name.", "Masukkan nama anda.");
    if (signup && businessName.trim().length < 2) e.businessName = t("Enter your business name.", "Masukkan nama perniagaan anda.");
    if (!/^\S+@\S+\.\S+$/.test(email)) e.email = t("Enter a valid e-mail address.", "Masukkan alamat e-mel yang sah.");
    if (password.length < (signup ? 8 : 1)) e.password = signup ? t("Use at least 8 characters.", "Gunakan sekurang-kurangnya 8 aksara.") : t("Enter your password.", "Masukkan kata laluan anda.");
    setErrors(e);
    if (Object.keys(e).length) return;

    const supabase = getSupabase();
    if (!supabase) {
      setFormError(
        t(
          "Sign-in isn't connected in this deployment yet (Supabase keys are not configured). You can explore the full demo account instead.",
          "Log masuk belum disambungkan dalam pemasangan ini (kunci Supabase belum ditetapkan). Anda boleh meneroka akaun demo penuh.",
        ),
      );
      return;
    }
    setBusy(true);
    try {
      if (signup) {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { full_name: fullName.trim(), business_name: businessName.trim() },
            emailRedirectTo: `${window.location.origin}/overview`,
          },
        });
        if (error) throw error;
        if (!data.session) {
          setConfirmSent(true);
          return;
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      }
      setDemoBrowser(false);
      router.push("/overview");
    } catch (err) {
      setFormError(authMessage(err instanceof Error ? err.message : String(err), t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      {/* Form side */}
      <div className="flex flex-col px-6 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <Logo />
          <LanguageSwitch />
        </div>
        <div className="mx-auto flex w-full max-w-[400px] flex-1 flex-col justify-center py-10">
          <motion.div initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.45, ease: EASE }}>
            {confirmSent ? (
              <div className="text-center">
                <span className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-success-soft text-success">
                  <MailCheck className="size-6" />
                </span>
                <h1 className="mt-5 text-2xl font-semibold tracking-tight text-ink">{t("Check your inbox", "Semak peti masuk anda")}</h1>
                <p className="mt-2 text-sm leading-relaxed text-muted">
                  {t(
                    `We sent a confirmation link to ${email}. Open it to activate your account, then sign in.`,
                    `Kami telah menghantar pautan pengesahan ke ${email}. Buka pautan itu untuk mengaktifkan akaun anda, kemudian log masuk.`,
                  )}
                </p>
                <Button asChild variant="secondary" className="mt-6">
                  <Link href="/login">{t("Back to sign in", "Kembali ke log masuk")}</Link>
                </Button>
              </div>
            ) : (
              <>
                <h1 className="text-[28px] font-semibold leading-tight tracking-tight text-ink">
                  {signup ? t("Create your account", "Cipta akaun anda") : t("Welcome back", "Selamat kembali")}
                </h1>
                <p className="mt-2 text-sm text-muted">
                  {signup
                    ? t("Start managing your homestays in minutes.", "Mula urus homestay anda dalam beberapa minit.")
                    : t("Sign in to manage your homestay business.", "Log masuk untuk mengurus perniagaan homestay anda.")}
                </p>

                <button
                  type="button"
                  onClick={enterDemo}
                  disabled={demoBusy}
                  className="group mt-7 flex w-full items-center gap-3.5 rounded-2xl border border-royal/25 bg-gradient-to-r from-royal-50 to-white p-4 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-royal/50 hover:shadow-[var(--shadow-lift)]"
                >
                  <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-royal text-white shadow-[0_6px_16px_-6px_rgb(65_105_225/0.7)]">
                    <PlayCircle className="size-5" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-ink">{t("Explore the live demo", "Teroka demo secara langsung")}</span>
                    <span className="block text-xs text-muted">
                      {t("Azren Hospitality Group · 3 properties · no sign-up", "Azren Hospitality Group · 3 hartanah · tanpa daftar")}
                    </span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-royal transition-transform duration-300 group-hover:translate-x-1" />
                </button>

                <div className="my-6 flex items-center gap-3 text-xs text-faint">
                  <span className="h-px flex-1 bg-line" />
                  {signup ? t("or sign up with e-mail", "atau daftar dengan e-mel") : t("or sign in with e-mail", "atau log masuk dengan e-mel")}
                  <span className="h-px flex-1 bg-line" />
                </div>

                <form onSubmit={submit} noValidate className="grid gap-4">
                  {signup && (
                    <>
                      <Field label={t("Your name", "Nama anda")} error={errors.fullName} htmlFor="fullName">
                        <Input id="fullName" value={fullName} onChange={(e) => setFullName(e.target.value)} autoComplete="name" aria-invalid={!!errors.fullName} />
                      </Field>
                      <Field label={t("Business name", "Nama perniagaan")} error={errors.businessName} htmlFor="businessName">
                        <Input id="businessName" value={businessName} onChange={(e) => setBusinessName(e.target.value)} autoComplete="organization" aria-invalid={!!errors.businessName} />
                      </Field>
                    </>
                  )}
                  <Field label={t("E-mail", "E-mel")} error={errors.email} htmlFor="email">
                    <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" placeholder="nama@contoh.com" aria-invalid={!!errors.email} />
                  </Field>
                  <Field label={t("Password", "Kata laluan")} error={errors.password} htmlFor="password">
                    <Input
                      id="password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      autoComplete={signup ? "new-password" : "current-password"}
                      aria-invalid={!!errors.password}
                    />
                  </Field>
                  {formError && (
                    <p role="alert" className="flex items-start gap-2 rounded-xl bg-danger-soft px-3 py-2.5 text-[13px] leading-relaxed text-danger-ink duration-300 animate-in fade-in slide-in-from-top-1">
                      <Info className="mt-0.5 size-4 shrink-0" />
                      {formError}
                    </p>
                  )}
                  <Button type="submit" size="lg" loading={busy} className="mt-1 w-full">
                    {signup ? t("Create account", "Cipta akaun") : t("Sign in", "Log masuk")}
                  </Button>
                </form>

                {!isSupabaseConfigured && (
                  <p className="mt-4 flex items-start gap-2 rounded-xl bg-canvas px-3 py-2.5 text-xs leading-relaxed text-muted">
                    <Info className="mt-0.5 size-3.5 shrink-0 text-royal" />
                    {t(
                      "Accounts need a Supabase project. Until its keys are added, only the demo is available.",
                      "Akaun memerlukan projek Supabase. Sehingga kuncinya ditambah, hanya demo tersedia.",
                    )}
                  </p>
                )}

                <p className="mt-6 text-center text-sm text-muted">
                  {signup ? t("Already have an account?", "Sudah ada akaun?") : t("New to HomestayPro?", "Baharu di HomestayPro?")}{" "}
                  <Link href={signup ? "/login" : "/signup"} className="font-medium text-royal hover:underline">
                    {signup ? t("Sign in", "Log masuk") : t("Create an account", "Cipta akaun")}
                  </Link>
                </p>
              </>
            )}
          </motion.div>
        </div>
        <p className="text-center text-xs text-faint">© HomestayPro · {t("Made for Malaysian hosts", "Dibina untuk hos Malaysia")}</p>
      </div>

      {/* Visual side */}
      <div className="relative hidden overflow-hidden lg:block">
        <video
          className="absolute inset-0 size-full object-cover"
          src="/media/highlands.mp4"
          poster="/media/highlands-poster.webp"
          autoPlay
          muted
          loop
          playsInline
          aria-hidden
        />
        <div className="absolute inset-0 bg-[linear-gradient(180deg,rgb(11_23_48/0.55)_0%,rgb(11_23_48/0.15)_40%,rgb(11_23_48/0.8)_100%)]" />
        <div className="relative flex h-full flex-col justify-between p-12 text-white">
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.2, ease: EASE }} className="text-sm font-medium tracking-wide text-white/80">
            {t("Manage Smarter. Host Better. Earn More.", "Urus Lebih Bijak. Layan Lebih Baik. Jana Lebih Banyak.")}
          </motion.p>
          <div>
            <motion.h2
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.55, delay: 0.3, ease: EASE }}
              className="max-w-lg text-[40px] font-semibold leading-[1.1] tracking-tight"
            >
              {t("Your Homestay Business, Simplified.", "Perniagaan Homestay Anda, Dipermudahkan.")}
            </motion.h2>
            <motion.p initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay: 0.42, ease: EASE }} className="mt-4 max-w-md text-[15px] leading-relaxed text-white/80">
              {t(
                "Bookings, calendar, payments, housekeeping and reports for every property — in one calm place.",
                "Tempahan, kalendar, bayaran, pembersihan dan laporan untuk setiap hartanah — di satu tempat yang tenang.",
              )}
            </motion.p>
            <div className="mt-8 grid max-w-xl grid-cols-3 gap-3">
              {[
                { icon: CalendarCheck, en: "No double bookings", ms: "Tiada tempahan bertindih" },
                { icon: TrendingUp, en: "Profit per property", ms: "Untung setiap hartanah" },
                { icon: BedDouble, en: "Cleaning auto-assigned", ms: "Pembersihan automatik" },
              ].map((f, i) => (
                <motion.div
                  key={f.en}
                  initial={{ opacity: 0, y: 14 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.45, delay: 0.55 + i * 0.08, ease: EASE }}
                  className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md"
                >
                  <f.icon className="size-5 text-[#bcd0ff]" />
                  <p className="mt-2.5 text-[13px] font-medium leading-snug">{t(f.en, f.ms)}</p>
                </motion.div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
