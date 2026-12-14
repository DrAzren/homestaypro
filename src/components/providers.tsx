"use client";

import { MotionConfig } from "framer-motion";
import * as React from "react";
import { Toaster } from "sonner";
import { useUi } from "@/store/ui";
import { TooltipProvider } from "./ui/overlay";

/** App-wide client providers: motion preferences, tooltips, toasts, persisted UI preferences. */
export function Providers({ children }: { children: React.ReactNode }) {
  React.useEffect(() => {
    void useUi.persist.rehydrate();
  }, []);
  const lang = useUi((s) => s.lang);
  React.useEffect(() => {
    document.documentElement.lang = lang === "ms" ? "ms" : "en";
  }, [lang]);

  return (
    // reducedMotion="user" turns transforms into simple fades for people who ask for less motion.
    <MotionConfig reducedMotion="user" transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}>
      <TooltipProvider delayDuration={250} skipDelayDuration={200}>
        {children}
      </TooltipProvider>
      <Toaster
        position="top-right"
        offset={{ top: 76, right: 20 }}
        mobileOffset={{ top: 68, right: 12, left: 12 }}
        duration={4200}
        toastOptions={{
          classNames: {
            toast:
              "!rounded-[16px] !border !border-line !bg-surface !text-ink !shadow-[var(--shadow-pop)] !font-sans !text-sm !p-4 !gap-3",
            title: "!font-semibold",
            description: "!text-muted",
            success: "[&_[data-icon]]:!text-success",
            error: "[&_[data-icon]]:!text-danger",
            warning: "[&_[data-icon]]:!text-warning",
            info: "[&_[data-icon]]:!text-royal",
          },
        }}
      />
    </MotionConfig>
  );
}
