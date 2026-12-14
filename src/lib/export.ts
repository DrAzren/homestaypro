import { paymentSummary } from "./calc/bookings";
import { PAYMENT_METHOD, PAYMENT_TYPE } from "./constants";
import { fmtDate, fmtDateTime, money } from "./format";
import type { Booking, Business, Guest, Lang, Payment, Property } from "./types";

export interface Column<T> {
  header: string;
  value: (row: T) => string | number;
  align?: "left" | "right";
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function slug(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

/** Export rows as a CSV file (UTF-8 with BOM so Excel opens it correctly). */
export function exportCsv<T>(title: string, columns: Column<T>[], rows: readonly T[]) {
  const esc = (v: string | number) => {
    let s = String(v ?? "");
    // Neutralise spreadsheet formula injection from user-entered text.
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [columns.map((c) => esc(c.header)).join(",")];
  for (const r of rows) lines.push(columns.map((c) => esc(c.value(r))).join(","));
  download(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${slug(title)}.csv`);
}

const NAVY: [number, number, number] = [23, 43, 77];
const ROYAL: [number, number, number] = [65, 105, 225];
const MUTED: [number, number, number] = [107, 119, 140];

/** jsPDF's built-in fonts have no "−" glyph. */
const pdfText = (s: string | number) => String(s).replace(/−/g, "-");

export interface PdfReport<T> {
  title: string;
  subtitle?: string;
  business: Pick<Business, "name" | "is_demo">;
  columns: Column<T>[];
  rows: readonly T[];
  /** Label/value pairs printed above the table */
  summary?: [label: string, value: string][];
  /** Extra note printed under the table (e.g. how figures are defined) */
  note?: string;
  landscape?: boolean;
}

/** Export a branded A4 PDF report. Libraries are loaded on demand. */
export async function exportPdf<T>(report: PdfReport<T>) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ orientation: report.landscape ? "landscape" : "portrait", unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 76, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold").setFontSize(17).text(pdfText(report.title), M, 36);
  doc.setFont("helvetica", "normal").setFontSize(10).text(pdfText(report.subtitle ?? ""), M, 54);
  doc.setFont("helvetica", "bold").setFontSize(11).text("HomestayPro", W - M, 34, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9).text(pdfText(report.business.name), W - M, 50, { align: "right" });

  let y = 100;
  if (report.business.is_demo) {
    doc.setTextColor(161, 92, 7).setFontSize(9).setFont("helvetica", "bold");
    doc.text("DEMONSTRATION DATA - not real financial records", M, y);
    y += 18;
  }
  if (report.summary?.length) {
    const colW = (W - M * 2) / Math.min(4, report.summary.length);
    report.summary.forEach(([label, value], i) => {
      const x = M + (i % 4) * colW;
      const yy = y + Math.floor(i / 4) * 40;
      doc.setTextColor(...MUTED).setFont("helvetica", "normal").setFontSize(8.5).text(pdfText(label).toUpperCase(), x, yy);
      doc.setTextColor(...NAVY).setFont("helvetica", "bold").setFontSize(13).text(pdfText(value), x, yy + 16);
    });
    y += Math.ceil(report.summary.length / 4) * 40 + 8;
  }

  autoTable(doc, {
    startY: y,
    margin: { left: M, right: M },
    head: [report.columns.map((c) => c.header)],
    body: report.rows.map((r) => report.columns.map((c) => pdfText(c.value(r)))),
    styles: { font: "helvetica", fontSize: 9, cellPadding: 6, textColor: NAVY, lineColor: [228, 233, 242], lineWidth: 0.5 },
    headStyles: { fillColor: [238, 243, 255], textColor: NAVY, fontStyle: "bold" },
    alternateRowStyles: { fillColor: [250, 251, 253] },
    columnStyles: Object.fromEntries(report.columns.map((c, i) => [i, { halign: c.align ?? "left" }])),
    didParseCell: (d) => {
      if (d.section === "head") d.cell.styles.halign = report.columns[d.column.index].align ?? "left";
    },
  });

  const end = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y;
  if (report.note) {
    doc.setTextColor(...MUTED).setFont("helvetica", "italic").setFontSize(8.5);
    doc.text(doc.splitTextToSize(pdfText(report.note), W - M * 2), M, end + 20);
  }
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    const H = doc.internal.pageSize.getHeight();
    doc.setTextColor(...MUTED).setFont("helvetica", "normal").setFontSize(8);
    doc.text(`Generated ${fmtDateTime(new Date().toISOString())} (Asia/Kuala_Lumpur)`, M, H - 22);
    doc.text(`Page ${i} of ${pages}`, W - M, H - 22, { align: "right" });
  }
  doc.save(`${slug(report.title)}.pdf`);
}

/** Downloadable receipt for one recorded payment. States plainly whether the payment has been verified. */
export async function downloadReceipt(args: {
  payment: Payment;
  booking: Booking;
  guest: Guest | undefined;
  property: Property | undefined;
  business: Business;
  allPayments: readonly Payment[];
  lang: Lang;
}) {
  const { payment, booking, guest, property, business, allPayments, lang } = args;
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "pt", format: "a5" });
  const W = doc.internal.pageSize.getWidth();
  const M = 32;
  const ms = lang === "ms";
  const isRefund = payment.type === "refund";

  doc.setFillColor(...NAVY);
  doc.rect(0, 0, W, 70, "F");
  doc.setTextColor(255).setFont("helvetica", "bold").setFontSize(16);
  doc.text(isRefund ? (ms ? "RESIT BAYARAN BALIK" : "REFUND RECEIPT") : ms ? "RESIT BAYARAN" : "PAYMENT RECEIPT", M, 34);
  doc.setFont("helvetica", "normal").setFontSize(9).text(pdfText(business.name), M, 52);
  doc.setFontSize(9).text(`#${payment.id.slice(0, 8).toUpperCase()}`, W - M, 34, { align: "right" });
  doc.text(fmtDate(payment.paid_at), W - M, 52, { align: "right" });

  let y = 96;
  if (business.is_demo) {
    doc.setTextColor(161, 92, 7).setFont("helvetica", "bold").setFontSize(8.5);
    doc.text(ms ? "DATA DEMONSTRASI - bukan resit sebenar" : "DEMONSTRATION DATA - not a real receipt", M, y);
    y += 18;
  }
  doc.setTextColor(...MUTED).setFont("helvetica", "normal").setFontSize(8.5).text(ms ? "JUMLAH" : "AMOUNT", M, y);
  doc.setTextColor(...ROYAL).setFont("helvetica", "bold").setFontSize(26).text(pdfText(money(payment.amount)), M, y + 28);
  y += 52;

  const row = (label: string, value: string) => {
    doc.setTextColor(...MUTED).setFont("helvetica", "normal").setFontSize(9).text(label, M, y);
    doc.setTextColor(...NAVY).setFont("helvetica", "bold").text(pdfText(value), W - M, y, { align: "right", maxWidth: W - M * 2 - 110 });
    doc.setDrawColor(228, 233, 242).line(M, y + 8, W - M, y + 8);
    y += 22;
  };
  row(ms ? "Diterima daripada" : isRefund ? "Refunded to" : "Received from", guest?.full_name ?? "-");
  row(ms ? "Tempahan" : "Booking", booking.reference);
  row(ms ? "Hartanah" : "Property", property?.name ?? "-");
  row(ms ? "Penginapan" : "Stay", `${fmtDate(booking.check_in)} - ${fmtDate(booking.check_out)}`);
  row(ms ? "Jenis" : "Type", PAYMENT_TYPE[payment.type][lang]);
  row(ms ? "Kaedah" : "Method", PAYMENT_METHOD[payment.method][lang]);
  if (payment.reference) row(ms ? "Rujukan transaksi" : "Transaction reference", payment.reference);

  const s = paymentSummary(booking, allPayments);
  y += 6;
  row(ms ? "Jumlah tempahan" : "Total booking amount", money(s.total));
  row(ms ? "Jumlah dibayar" : "Total paid to date", money(s.net));
  row(ms ? "Baki tertunggak" : "Outstanding balance", money(s.outstanding));

  y += 10;
  doc.setFont("helvetica", "bold").setFontSize(9);
  if (payment.verified) {
    doc.setTextColor(11, 122, 77);
    doc.text(pdfText(`${ms ? "Disahkan oleh" : "Verified by"} ${payment.verified_by ?? "-"}`), M, y);
  } else {
    doc.setTextColor(161, 92, 7);
    doc.text(
      doc.splitTextToSize(
        ms
          ? "BELUM DISAHKAN - bayaran ini direkodkan tetapi belum disahkan oleh pengguna yang diberi kuasa."
          : "UNVERIFIED - this payment has been recorded but not yet confirmed by an authorised user.",
        W - M * 2,
      ),
      M,
      y,
    );
  }
  const H = doc.internal.pageSize.getHeight();
  doc.setTextColor(...MUTED).setFont("helvetica", "normal").setFontSize(8);
  doc.text(`${business.name} - ${business.phone || business.email || ""}`, M, H - 34);
  doc.text(ms ? "Dijana oleh HomestayPro" : "Generated by HomestayPro", M, H - 22);
  doc.save(`receipt-${booking.reference}-${payment.id.slice(0, 8)}.pdf`);
}
