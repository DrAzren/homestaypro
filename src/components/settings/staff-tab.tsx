"use client";

import { Check, Lock, Minus, MoreHorizontal, Pencil, Plus, Trash2, UserPlus, Users } from "lucide-react";
import Link from "next/link";
import * as React from "react";
import { useResetOn } from "@/components/ui/use-last";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Avatar, Badge, DemoTag, EmptyState } from "@/components/ui/display";
import { Field, Input, Select, Switch } from "@/components/ui/form";
import { Dialog, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/overlay";
import { ROLE, ROLES } from "@/lib/constants";
import { errorText } from "@/lib/data/adapter";
import { can, PERMISSION_GROUPS, planFor } from "@/lib/permissions";
import type { Role, Staff } from "@/lib/types";
import { createRow, deleteRow, updateRow, useApp } from "@/store/app";
import { useFeature, useLang, useRole, useT } from "@/store/hooks";
import { ui } from "@/store/ui";
import { Notice, Section } from "./section";

const ROLE_TONE: Record<Role, "navy" | "royal" | "success" | "slate"> = { owner: "navy", admin: "royal", manager: "success", cleaner: "slate" };

function StaffDialog({ open, onClose, staff }: { open: boolean; onClose: () => void; staff: Staff | null }) {
  const t = useT();
  const lang = useLang();
  const myRole = useRole();
  const all = useApp((s) => s.staff);
  const mode = useApp((s) => s.mode);
  const [form, setForm] = React.useState({ full_name: "", phone: "", email: "", role: "cleaner" as Role, active: true });
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  useResetOn(open ? (staff ?? "new") : null, (key) => {
    if (!key) return;
    setErrors({});
    setForm(staff ? { full_name: staff.full_name, phone: staff.phone, email: staff.email, role: staff.role, active: staff.active } : { full_name: "", phone: "", email: "", role: "cleaner", active: true });
  });

  // Only the owner hands out the admin role; nobody creates a second owner here.
  const roleOptions = ROLES.filter((r) => r !== "owner" && (r !== "admin" || myRole === "owner")).map((r) => ({
    value: r,
    text: t(ROLE[r]),
    label: (
      <span className="block">
        <span className="block font-medium">{t(ROLE[r])}</span>
        <span className="block text-xs text-muted">{t(ROLE[r].desc)}</span>
      </span>
    ),
  }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    const email = form.email.trim().toLowerCase();
    if (form.full_name.trim().length < 2) err.full_name = t("Enter the person's name.", "Masukkan nama pekerja.");
    if (email && !/^\S+@\S+\.\S+$/.test(email)) err.email = t("Enter a valid e-mail address.", "Masukkan alamat e-mel yang sah.");
    if (email && all.some((s) => s.id !== staff?.id && s.email.toLowerCase() === email)) err.email = t("Another staff member already uses this e-mail.", "Pekerja lain sudah menggunakan e-mel ini.");
    if (form.phone.trim() && !/^\+?[\d\s-]{7,16}$/.test(form.phone.trim())) err.phone = t("Enter a valid phone number.", "Masukkan nombor telefon yang sah.");
    if (!email && !form.phone.trim()) err.phone = t("Add a phone number or an e-mail.", "Tambah nombor telefon atau e-mel.");
    setErrors(err);
    if (Object.keys(err).length) return;
    setBusy(true);
    try {
      const values = { full_name: form.full_name.trim(), phone: form.phone.trim(), email, role: form.role, active: form.active };
      if (staff) await updateRow("staff", staff.id, values);
      else await createRow("staff", { ...values, user_id: null });
      toast.success(staff ? t("Staff member updated", "Pekerja dikemas kini") : t(`${values.full_name} added`, `${values.full_name} ditambah`));
      onClose();
    } catch (e2) {
      toast.error(errorText(e2, lang));
    } finally {
      setBusy(false);
    }
  };

  const isOwnerRow = staff?.role === "owner";

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => !o && onClose()}
      title={staff ? t("Edit staff member", "Sunting pekerja") : t("Add staff member", "Tambah pekerja")}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} type="button">
            {t("Cancel", "Batal")}
          </Button>
          <Button type="submit" form="staff-form" loading={busy}>
            {staff ? t("Save", "Simpan") : t("Add", "Tambah")}
          </Button>
        </>
      }
    >
      <form id="staff-form" onSubmit={submit} noValidate className="grid gap-4">
        <Field label={t("Full name", "Nama penuh")} error={errors.full_name} required htmlFor="st-name">
          <Input id="st-name" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} aria-invalid={!!errors.full_name} />
        </Field>
        <Field label={t("Phone", "Telefon")} error={errors.phone} htmlFor="st-phone">
          <Input id="st-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} inputMode="tel" placeholder="+60 12-345 6789" aria-invalid={!!errors.phone} />
        </Field>
        <Field
          label={t("E-mail", "E-mel")}
          error={errors.email}
          hint={
            mode === "demo"
              ? t("Demo: no invitation is sent and no login is created.", "Demo: tiada jemputan dihantar dan tiada log masuk dicipta.")
              : t("They get access with this role when they create a HomestayPro account using this e-mail and confirm it.", "Mereka mendapat akses dengan peranan ini apabila mencipta akaun HomestayPro menggunakan e-mel ini dan mengesahkannya.")
          }
          htmlFor="st-email"
        >
          <Input id="st-email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} disabled={!!staff?.user_id} aria-invalid={!!errors.email} />
        </Field>
        {!isOwnerRow && (
          <>
            <Field label={t("Role", "Peranan")}>
              <Select<Role> value={form.role} onValueChange={(role) => setForm({ ...form, role })} options={roleOptions} aria-label={t("Role", "Peranan")} />
            </Field>
            <label className="flex items-center justify-between gap-4 rounded-2xl bg-canvas px-4 py-3">
              <span>
                <span className="block text-sm font-medium text-ink">{t("Active", "Aktif")}</span>
                <span className="block text-[13px] text-muted">{t("Inactive staff lose access and can't be assigned work.", "Pekerja tidak aktif hilang akses dan tidak boleh diberi tugasan.")}</span>
              </span>
              <Switch checked={form.active} onCheckedChange={(active) => setForm({ ...form, active })} aria-label={t("Active", "Aktif")} />
            </label>
          </>
        )}
      </form>
    </Dialog>
  );
}

function RolesMatrix() {
  const t = useT();
  return (
    <Section title={t("Roles & permissions", "Peranan & kebenaran")} description={t("What each role can do. The same rules are enforced by the database, not only by this screen.", "Apa yang setiap peranan boleh lakukan. Peraturan yang sama dikuatkuasakan oleh pangkalan data, bukan hanya skrin ini.")}>
      <div className="scroll-thin -mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
        <table className="w-full min-w-[520px] border-collapse text-sm">
          <thead>
            <tr>
              <th className="pb-3 text-left text-[11px] font-semibold uppercase tracking-wider text-muted">{t("Permission", "Kebenaran")}</th>
              {ROLES.map((r) => (
                <th key={r} className="w-[84px] pb-3 text-center">
                  <Badge tone={ROLE_TONE[r]}>{t(ROLE[r])}</Badge>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_GROUPS.map((g) => (
              <React.Fragment key={g.en}>
                <tr>
                  <td colSpan={5} className="pb-1.5 pt-4 text-xs font-semibold text-ink-2">
                    {t(g.en, g.ms)}
                  </td>
                </tr>
                {g.items.map((item) => (
                  <tr key={item.p} className="border-t border-line-soft">
                    <td className="py-2.5 pr-3 text-ink-2">{t(item.en, item.ms)}</td>
                    {ROLES.map((r) => {
                      const ok = can(r, item.p);
                      return (
                        <td key={r} className="py-2.5 text-center">
                          {ok ? (
                            <span className="inline-flex size-6 items-center justify-center rounded-full bg-success-soft text-success">
                              <Check className="size-3.5" strokeWidth={3} />
                              <span className="sr-only">{t("Allowed", "Dibenarkan")}</span>
                            </span>
                          ) : (
                            <span className="inline-flex size-6 items-center justify-center text-faint">
                              <Minus className="size-3.5" />
                              <span className="sr-only">{t("Not allowed", "Tidak dibenarkan")}</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </React.Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </Section>
  );
}

export function StaffTab() {
  const t = useT();
  const lang = useLang();
  const myRole = useRole();
  const staff = useApp((s) => s.staff);
  const mode = useApp((s) => s.mode);
  const myId = useApp((s) => s.profile?.id);
  const hasStaff = useFeature("staff");
  const [editing, setEditing] = React.useState<Staff | null>(null);
  const [open, setOpen] = React.useState(false);

  const canTouch = (s: Staff) => hasStaff && s.role !== "owner" && (myRole === "owner" || s.role !== "admin");

  const remove = (s: Staff) =>
    ui.confirm({
      title: t(`Remove ${s.full_name}?`, `Buang ${s.full_name}?`),
      description: t(
        "They lose access immediately. Cleaning tasks assigned to them become unassigned.",
        "Mereka hilang akses serta-merta. Tugasan pembersihan yang diberikan kepada mereka menjadi tidak ditugaskan.",
      ),
      confirmLabel: t("Remove", "Buang"),
      tone: "danger",
      onConfirm: async () => {
        try {
          // Keep demo data consistent with the database rule (assignee is set to null).
          const tasks = useApp.getState().housekeeping_tasks.filter((x) => x.assignee_id === s.id);
          if (mode === "demo") for (const task of tasks) await updateRow("housekeeping_tasks", task.id, { assignee_id: null });
          await deleteRow("staff", s.id);
          if (mode !== "demo") useApp.setState((st) => ({ housekeeping_tasks: st.housekeeping_tasks.map((x) => (x.assignee_id === s.id ? { ...x, assignee_id: null } : x)) }));
          toast.success(t(`${s.full_name} removed`, `${s.full_name} dibuang`));
        } catch (e) {
          toast.error(errorText(e, lang));
        }
      },
    });

  const toggleActive = async (s: Staff, active: boolean) => {
    try {
      await updateRow("staff", s.id, { active });
      toast.success(active ? t(`${s.full_name} is active again`, `${s.full_name} aktif semula`) : t(`${s.full_name} deactivated`, `${s.full_name} dinyahaktifkan`));
    } catch (e) {
      toast.error(errorText(e, lang));
    }
  };

  const access = (s: Staff) => {
    if (mode === "demo") return { tone: "slate" as const, label: t("Demo directory", "Direktori demo") };
    if (s.user_id) return { tone: "success" as const, label: t("Has signed in", "Sudah log masuk") };
    if (s.email) return { tone: "warning" as const, label: t("Waiting for sign-up", "Menunggu pendaftaran") };
    return { tone: "slate" as const, label: t("No login", "Tiada log masuk") };
  };

  return (
    <>
      {!hasStaff && (
        <Notice tone="warning">
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Lock className="size-3.5" />
            {t(`Staff management is part of the ${planFor("staff").name} plan.`, `Pengurusan pekerja ialah sebahagian daripada pelan ${planFor("staff").name}.`)}
            <Link href="/settings?tab=subscription" className="font-semibold underline underline-offset-2">
              {t("See plans", "Lihat pelan")}
            </Link>
          </p>
        </Notice>
      )}
      <Section
        title={
          <>
            {t("Team", "Pasukan")} {mode === "demo" && <DemoTag />}
          </>
        }
        description={t(`${staff.filter((s) => s.active).length} active of ${staff.length}`, `${staff.filter((s) => s.active).length} aktif daripada ${staff.length}`)}
        action={
          hasStaff && (
            <Button
              size="sm"
              onClick={() => {
                setEditing(null);
                setOpen(true);
              }}
            >
              <UserPlus className="size-4" />
              {t("Add staff", "Tambah pekerja")}
            </Button>
          )
        }
      >
        {staff.length === 0 ? (
          <EmptyState icon={Users} title={t("No staff yet", "Belum ada pekerja")} description={t("Add cleaners and managers to assign work to them.", "Tambah pencuci dan pengurus untuk memberikan tugasan kepada mereka.")} />
        ) : (
          <ul className="divide-y divide-line-soft">
            {staff.map((s) => {
              const a = access(s);
              const editable = canTouch(s);
              return (
                <li key={s.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3.5 first:pt-0 last:pb-0">
                  <Avatar name={s.full_name} size={40} className={s.active ? undefined : "opacity-50"} />
                  <div className="min-w-0 flex-1">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-ink">
                      <span className="truncate">{s.full_name}</span>
                      {(s.user_id && s.user_id === myId) || (mode === "demo" && s.role === "owner") ? <span className="text-xs font-normal text-muted">({t("you", "anda")})</span> : null}
                      {!s.active && <Badge tone="slate">{t("Inactive", "Tidak aktif")}</Badge>}
                    </p>
                    <p className="truncate text-[13px] text-muted">{[s.phone, s.email].filter(Boolean).join(" · ") || "—"}</p>
                  </div>
                  <Badge tone={a.tone} dot>
                    {a.label}
                  </Badge>
                  <Badge tone={ROLE_TONE[s.role]}>{t(ROLE[s.role])}</Badge>
                  {editable ? (
                    <div className="flex items-center gap-1">
                      <Switch checked={s.active} onCheckedChange={(v) => void toggleActive(s, v)} aria-label={t(`${s.full_name} active`, `${s.full_name} aktif`)} />
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon-sm" aria-label={t(`Actions for ${s.full_name}`, `Tindakan untuk ${s.full_name}`)}>
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => {
                              setEditing(s);
                              setOpen(true);
                            }}
                          >
                            <Pencil className="size-4" />
                            {t("Edit", "Sunting")}
                          </DropdownMenuItem>
                          <DropdownMenuItem tone="danger" onSelect={() => remove(s)}>
                            <Trash2 className="size-4" />
                            {t("Remove", "Buang")}
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  ) : (
                    <span className="w-[76px]" aria-hidden />
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {hasStaff && mode !== "demo" && (
          <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-muted">
            <Plus className="mt-0.5 size-3.5 shrink-0" />
            {t(
              "HomestayPro does not send invitation e-mails yet. Ask each person to create an account with the e-mail you entered here — once they confirm it, they join this business with the role you chose.",
              "HomestayPro belum menghantar e-mel jemputan. Minta setiap orang mencipta akaun dengan e-mel yang anda masukkan di sini — setelah disahkan, mereka menyertai perniagaan ini dengan peranan yang anda pilih.",
            )}
          </p>
        )}
      </Section>
      <RolesMatrix />
      <StaffDialog open={open} onClose={() => setOpen(false)} staff={editing} />
    </>
  );
}
