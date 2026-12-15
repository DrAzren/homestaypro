"use client";

import { ChevronDown, Download, FileSpreadsheet, FileText, Lock } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";
import { toast } from "sonner";
import { Button, type ButtonProps } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/overlay";
import { errorText } from "@/lib/data/adapter";
import { planFor } from "@/lib/permissions";
import { useFeature, useLang, useT } from "@/store/hooks";

/**
 * "Export" button with CSV and PDF choices.
 * PDF is a paid-plan feature: without it the item explains why and leads to the
 * plans page instead of doing nothing.
 */
export function ExportMenu({
  onCsv,
  onPdf,
  label,
  disabled,
  variant = "secondary",
  size,
}: {
  onCsv: () => void;
  onPdf?: () => void | Promise<void>;
  label?: string;
  disabled?: boolean;
  variant?: ButtonProps["variant"];
  size?: ButtonProps["size"];
}) {
  const t = useT();
  const lang = useLang();
  const router = useRouter();
  const pdfAllowed = useFeature("pdf_reports");
  const [busy, setBusy] = React.useState(false);
  const pdfPlan = planFor("pdf_reports");

  const csv = () => {
    try {
      onCsv();
      toast.success(t("CSV file downloaded", "Fail CSV dimuat turun"));
    } catch (err) {
      toast.error(errorText(err, lang));
    }
  };
  const pdf = async () => {
    if (!onPdf) return;
    if (!pdfAllowed) {
      toast.info(
        t(`PDF reports are part of the ${pdfPlan.name} plan.`, `Laporan PDF termasuk dalam pelan ${pdfPlan.name}.`),
      );
      router.push("/settings?tab=subscription");
      return;
    }
    setBusy(true);
    try {
      await onPdf();
      toast.success(t("PDF report downloaded", "Laporan PDF dimuat turun"));
    } catch (err) {
      toast.error(errorText(err, lang));
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant={variant} size={size} disabled={disabled} loading={busy} data-testid="export-menu">
          {!busy && <Download />} {label ?? t("Export", "Eksport")} <ChevronDown className="!size-3.5 opacity-70" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel>{t("Download as", "Muat turun sebagai")}</DropdownMenuLabel>
        <DropdownMenuItem onSelect={csv} data-testid="export-csv">
          <FileSpreadsheet />
          <span className="flex-1">
            CSV <span className="text-muted">· {t("spreadsheet", "hamparan")}</span>
          </span>
        </DropdownMenuItem>
        {onPdf && (
          <DropdownMenuItem onSelect={() => void pdf()} data-testid="export-pdf">
            {pdfAllowed ? <FileText /> : <Lock />}
            <span className="flex-1">
              PDF{" "}
              <span className="text-muted">
                · {pdfAllowed ? t("print-ready report", "laporan sedia cetak") : t(`upgrade to ${pdfPlan.name}`, `naik taraf ke ${pdfPlan.name}`)}
              </span>
            </span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
