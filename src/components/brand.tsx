"use client";

import * as React from "react";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** HomestayPro house mark. */
export function LogoMark({ size = 32, className }: { size?: number; className?: string }) {
  // Unique per instance: a gradient defined inside a hidden copy of the logo would not paint.
  const gid = React.useId();
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" fill="none" className={className} aria-hidden>
      <rect width="40" height="40" rx="11" fill={`url(#${gid})`} />
      <path d="M9.5 19.5 20 10.5l10.5 9" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M12.5 18.5V28a1.5 1.5 0 0 0 1.5 1.5h12A1.5 1.5 0 0 0 27.500 28v-9.500" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="17.4" y="21.2" width="5.2" height="8.300" rx="1.300" fill="#DCEBFF" />
      <defs>
        <linearGradient id={gid} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop stopColor="#5B82F5" />
          <stop offset="1" stopColor="#2F53C9" />
        </linearGradient>
      </defs>
    </svg>
  );
}

export function Logo({ className, light, compact }: { className?: string; light?: boolean; compact?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark size={32} />
      {!compact && (
        <span className={cn("text-[17px] font-semibold tracking-tight", light ? "text-white" : "text-ink")}>
          Homestay<span className={light ? "text-[#9db6ff]" : "text-royal"}>Pro</span>
        </span>
      )}
    </span>
  );
}

const draw = (delay: number, duration = 0.7) => ({
  initial: { pathLength: 0, opacity: 0 },
  animate: { pathLength: 1, opacity: 1 },
  transition: { pathLength: { duration, ease: [0.4, 0, 0.2, 1] as const, delay }, opacity: { duration: 0.01, delay } },
});

/**
 * Branded loading screen: the house draws itself, the window lights up, and a
 * soft progress line sweeps underneath while the account loads.
 */
export function LoadingScreen({ label = "Preparing your workspace…" }: { label?: string }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-0 z-[100] flex flex-col items-center justify-center bg-[radial-gradient(1200px_600px_at_50%_-10%,#e7efff_0%,#f7f9fc_55%)]"
    >
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="flex flex-col items-center">
        <div className="relative">
          <motion.div
            className="absolute inset-0 rounded-[30px] bg-royal/20 blur-2xl"
            animate={{ opacity: [0.35, 0.7, 0.35], scale: [0.92, 1.05, 0.92] }}
            transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
          />
          <svg width="104" height="104" viewBox="0 0 104 104" fill="none" className="relative" aria-hidden>
            <rect width="104" height="104" rx="30" fill="url(#hp-load)" />
            {/* roof */}
            <motion.path d="M25 51 52 27.500 79 51" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" {...draw(0.15)} />
            {/* walls */}
            <motion.path d="M32.500 48.500V72a4 4 0 0 0 4 4h31a4 4 0 0 0 4-4V48.500" stroke="#fff" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" {...draw(0.55)} />
            {/* door, lit from inside */}
            <motion.rect
              x="45.500"
              y="55"
              width="13"
              height="21"
              rx="3.500"
              fill="#DCEBFF"
              initial={{ opacity: 0, scaleY: 0.4 }}
              animate={{ opacity: [0, 1, 0.75, 1], scaleY: 1 }}
              style={{ transformOrigin: "52px 76px" }}
              transition={{ duration: 0.9, delay: 1.1, ease: [0.4, 0, 0.2, 1] }}
            />
            {/* chimney smoke */}
            {[0, 1, 2].map((i) => (
              <motion.circle
                key={i}
                cx={69}
                cy={30}
                r={2.2}
                fill="#fff"
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0.7, 0], y: [0, -12], x: [0, 4] }}
                transition={{ duration: 2, delay: 1.4 + i * 0.65, repeat: Infinity, ease: "easeOut" }}
              />
            ))}
            <defs>
              <linearGradient id="hp-load" x1="10" y1="4" x2="94" y2="100" gradientUnits="userSpaceOnUse">
                <stop stopColor="#5B82F5" />
                <stop offset="1" stopColor="#2A49B8" />
              </linearGradient>
            </defs>
          </svg>
        </div>

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.5 }}
          className="mt-7 text-2xl font-semibold tracking-tight text-ink"
        >
          Homestay<span className="text-royal">Pro</span>
        </motion.p>
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.4, delay: 0.7 }} className="mt-1 text-sm text-muted">
          {label}
        </motion.p>

        <div className="mt-6 h-1 w-44 overflow-hidden rounded-full bg-navy/[0.08]">
          <motion.div
            className="h-full w-1/3 rounded-full bg-gradient-to-r from-royal/0 via-royal to-royal/0"
            animate={{ x: ["-110%", "330%"] }}
            transition={{ duration: 1.5, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </motion.div>
    </div>
  );
}
