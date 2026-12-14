"use client";

import { AlertTriangle, HelpCircle } from "lucide-react";
import { AlertDialog } from "radix-ui";
import * as React from "react";
import { toast } from "sonner";
import { errorText } from "@/lib/data/adapter";
import { useLang, useT } from "@/store/hooks";
import { useUi } from "@/store/ui";
import { Button } from "./button";

/** Renders the confirmation dialog requested through `ui.confirm(...)`. Mounted once in the app shell. */
export function ConfirmHost() {
  const request = useUi((s) => s.confirm);
  const t = useT();
  const lang = useLang();
  const [busy, setBusy] = React.useState(false);
  // Keep the last request while the close animation plays.
  const last = React.useRef(request);
  if (request) last.current = request;
  const r = request ?? last.current;
  const close = () => useUi.setState({ confirm: null });
  const danger = r?.tone !== "default";

  const run = async () => {
    if (!r) return;
    setBusy(true);
    try {
      await r.onConfirm();
      close();
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AlertDialog.Root open={!!request} onOpenChange={(o) => !o && !busy && close()}>
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="fixed inset-0 z-[90] bg-navy-950/40 backdrop-blur-[3px] duration-300 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=closed]:animate-out data-[state=closed]:fade-out-0" />
        <AlertDialog.Content className="fixed left-1/2 top-1/2 z-[90] w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[22px] border border-line bg-surface p-6 shadow-[var(--shadow-pop)] outline-none duration-300 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95">
          <div className="flex gap-4">
            <div
              className={
                danger
                  ? "flex size-11 shrink-0 items-center justify-center rounded-2xl bg-danger-soft text-danger"
                  : "flex size-11 shrink-0 items-center justify-center rounded-2xl bg-royal-50 text-royal"
              }
            >
              {danger ? <AlertTriangle className="size-5" /> : <HelpCircle className="size-5" />}
            </div>
            <div className="min-w-0">
              <AlertDialog.Title className="text-base font-semibold tracking-tight text-ink">{r?.title}</AlertDialog.Title>
              <AlertDialog.Description className="mt-1 text-sm leading-relaxed text-muted">
                {r?.description ?? t("This action cannot be undone.", "Tindakan ini tidak boleh dibatalkan.")}
              </AlertDialog.Description>
            </div>
          </div>
          <div className="mt-6 flex justify-end gap-2">
            <AlertDialog.Cancel asChild>
              <Button variant="secondary" disabled={busy}>
                {t("Cancel", "Batal")}
              </Button>
            </AlertDialog.Cancel>
            <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={run}>
              {r?.confirmLabel ?? t("Confirm", "Sahkan")}
            </Button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  );
}
