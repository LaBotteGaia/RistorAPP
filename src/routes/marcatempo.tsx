import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { ChevronLeft, ChevronRight, MonitorSmartphone, X } from "lucide-react";
import { AppShell } from "@/components/app/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { clockSettings, deviation, fmtMin, hm, minutesBetween, type ClockSettings } from "@/lib/clock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import type { Tenant } from "@/routes/wizard";

export const Route = createFileRoute("/marcatempo")({
  head: () => ({
    meta: [
      { title: "Marcatempo e presenze — Turni & Ferie" },
      { name: "description", content: "Impostazioni del marcatempo, tablet del locale e confronto tra ore pianificate e timbrate." },
      { property: "og:title", content: "Marcatempo e presenze — Turni & Ferie" },
      { property: "og:description", content: "Impostazioni del marcatempo, tablet del locale e confronto tra ore pianificate e timbrate." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Marcatempo e presenze" wide>{(t) => <Clock tenant={t} />}</AppShell>,
});

const monday = (d: Date) => { const x = new Date(d); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const toLocalInput = (iso: string | null) => { if (!iso) return ""; const d = new Date(iso); return `${ymd(d)}T${d.toTimeString().slice(0, 5)}`; };

function Clock({ tenant }: { tenant: Tenant }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [locId, setLocId] = useState("");
  const [week, setWeek] = useState(() => monday(new Date()));
  const locs = useQuery({ queryKey: ["clock-locs", tenant.id], queryFn: () => must(supabase.from("locations").select("id,name,clock_settings,kiosk_pin_hash").eq("tenant_id", tenant.id).order("created_at")) });
  useEffect(() => { if (!locId && locs.data?.[0]) setLocId(locs.data[0].id); }, [locs.data, locId]);
  const loc = locs.data?.find((l) => l.id === locId);
  const cfg = clockSettings(loc?.clock_settings);
  const end = new Date(week); end.setDate(end.getDate() + 7);

  const att = useQuery({
    queryKey: ["attendance", locId, ymd(week)], enabled: !!locId,
    queryFn: async () => {
      await supabase.rpc("attendance_refresh", { p_tenant: tenant.id });
      const [entries, shifts, emps, devices] = await Promise.all([
        must(supabase.from("time_entries").select("id,employee_id,clock_in,clock_out,auto_closed,in_method,out_method,note,shifts(starts_at,ends_at)").eq("location_id", locId).gte("clock_in", week.toISOString()).lt("clock_in", end.toISOString()).order("clock_in")),
        must(supabase.from("shifts").select("employee_id,starts_at,ends_at").eq("location_id", locId).gte("service_date", ymd(week)).lt("service_date", ymd(end)).neq("status", "cancelled").not("employee_id", "is", null)),
        must(supabase.from("employees").select("id,full_name,exempt_from_clock").eq("tenant_id", tenant.id).eq("active", true).order("full_name")),
        must(supabase.from("kiosk_devices").select("id,name,created_at,revoked_at").eq("location_id", locId).order("created_at")),
      ]);
      return { entries, shifts, emps, devices };
    },
  });
  const reload = () => { qc.invalidateQueries({ queryKey: ["attendance"] }); qc.invalidateQueries({ queryKey: ["clock-locs", tenant.id] }); };
  if (!locs.data) return <p className="text-muted-foreground">Caricamento…</p>;
  const d = att.data;
  const thisDevice = typeof window !== "undefined" ? localStorage.getItem("kiosk_token") : null;

  return (
    <div className="space-y-8">
      {locs.data.length > 1 && <div className="flex flex-wrap gap-2">{locs.data.map((l) => <Button key={l.id} variant={l.id === locId ? "default" : "outline"} onClick={() => setLocId(l.id)}>{l.name}</Button>)}</div>}

      <div className="grid gap-6 lg:grid-cols-2">
        {loc && <Settings key={loc.id} locId={loc.id} cfg={cfg} hasPin={!!loc.kiosk_pin_hash} onSaved={reload} />}
        <section className="space-y-3 rounded-xl border bg-card p-5">
          <h2 className="font-display text-xl">Tablet del locale</h2>
          <p className="text-sm text-muted-foreground">Registra il tablet una volta sola aprendo questa pagina sul tablet stesso. Poi avvia il marcatempo: il tablet esce dal tuo account e mostra solo il QR. Per uscire serve il PIN di sblocco; il resto del tablet resta libero.</p>
          {d?.devices.filter((x) => !x.revoked_at).map((x) => (
            <div key={x.id} className="flex items-center gap-2 rounded-lg border p-2 text-sm">
              <MonitorSmartphone className="h-4 w-4 text-primary" /><span className="mr-auto">{x.name} · dal {new Date(x.created_at).toLocaleDateString("it-IT")}</span>
              <Button size="sm" variant="ghost" aria-label="Revoca tablet" onClick={async () => { if (!confirm("Revocare questo tablet? Non potrà più mostrare il QR.")) return; await must(supabase.from("kiosk_devices").update({ revoked_at: new Date().toISOString() }).eq("id", x.id)); reload(); }}><X className="h-4 w-4" /></Button>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={async () => {
              const name = prompt("Nome del tablet (es. Spogliatoio)", "Tablet") ?? "";
              const { data, error } = await supabase.rpc("kiosk_register", { p_location: locId, p_name: name });
              if (error) { toast.error(error.message); return; }
              localStorage.setItem("kiosk_token", data as string); toast.success("Questo dispositivo è registrato come marcatempo"); reload();
            }}>Registra questo tablet</Button>
            <Button disabled={!thisDevice || !loc?.kiosk_pin_hash} onClick={async () => {
              localStorage.setItem("kiosk_mode", "1");
              await supabase.auth.signOut();
              navigate({ to: "/totem", replace: true });
            }}>Avvia marcatempo su questo dispositivo</Button>
          </div>
          {!loc?.kiosk_pin_hash && <p className="text-xs text-destructive">Imposta prima il PIN di sblocco totem.</p>}
          {!thisDevice && <p className="text-xs text-muted-foreground">Questo dispositivo non è ancora registrato.</p>}
        </section>
      </div>

      <section className="space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-auto font-display text-xl">Presenze della settimana</h2>
          <Button size="icon" variant="outline" aria-label="Settimana precedente" onClick={() => { const x = new Date(week); x.setDate(x.getDate() - 7); setWeek(x); }}><ChevronLeft className="h-4 w-4" /></Button>
          <span className="text-sm">{week.toLocaleDateString("it-IT", { day: "numeric", month: "short" })} – {new Date(end.getTime() - 864e5).toLocaleDateString("it-IT", { day: "numeric", month: "short" })}</span>
          <Button size="icon" variant="outline" aria-label="Settimana successiva" onClick={() => { const x = new Date(week); x.setDate(x.getDate() + 7); setWeek(x); }}><ChevronRight className="h-4 w-4" /></Button>
        </div>
        {!d ? <p className="text-muted-foreground">Caricamento…</p> : <>
          <div className="overflow-x-auto rounded-xl border bg-card">
            <table className="w-full text-sm">
              <thead><tr className="border-b text-left text-muted-foreground"><th className="p-2">Persona</th><th className="p-2 text-right">Pianificate</th><th className="p-2 text-right">Timbrate</th><th className="p-2 text-right">Differenza</th><th className="p-2">Note</th></tr></thead>
              <tbody>
                {d.emps.map((e) => {
                  const plan = d.shifts.filter((s) => s.employee_id === e.id).reduce((s, x) => s + minutesBetween(x.starts_at, x.ends_at), 0);
                  const mine = d.entries.filter((x) => x.employee_id === e.id);
                  const done = mine.filter((x) => x.clock_out).reduce((s, x) => s + minutesBetween(x.clock_in, x.clock_out!), 0);
                  if (!plan && !mine.length) return null;
                  const diff = done - plan;
                  return (
                    <tr key={e.id} className="border-b last:border-0">
                      <td className="p-2 font-medium">{e.full_name}</td>
                      <td className="p-2 text-right tabular-nums">{fmtMin(plan)}</td>
                      <td className="p-2 text-right tabular-nums">{e.exempt_from_clock ? "—" : fmtMin(done)}</td>
                      <td className={`p-2 text-right tabular-nums ${!e.exempt_from_clock && Math.abs(diff) > cfg.tolerance_min ? "font-semibold text-destructive" : ""}`}>{e.exempt_from_clock ? "" : `${diff >= 0 ? "+" : "−"}${fmtMin(Math.abs(diff))}`}</td>
                      <td className="p-2 text-xs text-muted-foreground">{e.exempt_from_clock ? "Accordo a forfait" : mine.some((x) => x.auto_closed) ? "Uscite automatiche da verificare" : mine.some((x) => !x.clock_out) ? "In servizio" : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <ManualEntry emps={d.emps} locId={locId} onSaved={reload} />
          <h3 className="font-display text-lg">Timbrature</h3>
          {d.entries.length === 0 && <p className="text-sm text-muted-foreground">Nessuna timbratura in questa settimana.</p>}
          <div className="space-y-2">
            {d.entries.map((x) => <EntryRow key={x.id} x={x as Entry} name={d.emps.find((e) => e.id === x.employee_id)?.full_name ?? "—"} tol={cfg.tolerance_min} onSaved={reload} />)}
          </div>
        </>}
      </section>
    </div>
  );
}

function ManualEntry({ emps, locId, onSaved }: { emps: { id: string; full_name: string }[]; locId: string; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ emp: "", day: ymd(new Date()), a: "", b: "", note: "" });
  if (!open) return <Button variant="outline" onClick={() => setOpen(true)}>+ Registra presenza manuale</Button>;
  const at = (t: string) => new Date(`${f.day}T${t}`);
  return (
    <div className="space-y-3 rounded-xl border bg-card p-4">
      <p className="text-sm font-semibold">Presenza manuale <span className="font-normal text-muted-foreground">— solo titolari e manager, resta tracciato chi l'ha inserita</span></p>
      <div className="grid gap-2 sm:grid-cols-5">
        <select className="h-9 rounded-md border bg-background px-2 text-sm" value={f.emp} onChange={(e) => setF({ ...f, emp: e.target.value })}>
          <option value="">Persona…</option>{emps.map((e) => <option key={e.id} value={e.id}>{e.full_name}</option>)}
        </select>
        <Input type="date" value={f.day} onChange={(e) => setF({ ...f, day: e.target.value })} />
        <Input type="time" aria-label="Entrata" value={f.a} onChange={(e) => setF({ ...f, a: e.target.value })} />
        <Input type="time" aria-label="Uscita" value={f.b} onChange={(e) => setF({ ...f, b: e.target.value })} />
        <Input placeholder="Motivo (obbligatorio)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
      </div>
      <div className="flex gap-2">
        <Button disabled={!f.emp || !f.a || !f.note.trim()} onClick={async () => {
          const inn = at(f.a); let out: Date | null = f.b ? at(f.b) : null;
          if (out && out <= inn) out = new Date(out.getTime() + 864e5); // uscita dopo mezzanotte
          const { error } = await supabase.rpc("manual_time_entry", { p_employee: f.emp, p_location: locId, p_in: inn.toISOString(), p_out: out?.toISOString() ?? null, p_note: f.note.trim() } as never);
          if (error) { toast.error(error.message); return; }
          toast.success("Presenza registrata"); setF({ ...f, a: "", b: "", note: "" }); setOpen(false); onSaved();
        }}>Salva presenza</Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>Annulla</Button>
      </div>
    </div>
  );
}

type Entry = { id: string; clock_in: string; clock_out: string | null; auto_closed: boolean; in_method: string; out_method: string | null; shifts: { starts_at: string; ends_at: string } | null };
const METHOD: Record<string, string> = { qr: "QR", pin: "PIN", auto: "automatica", manual: "corretta" };

function EntryRow({ x, name, tol, onSaved }: { x: Entry; name: string; tol: number; onSaved: () => void }) {
  const [edit, setEdit] = useState(false);
  const [a, setA] = useState(toLocalInput(x.clock_in)), [b, setB] = useState(toLocalInput(x.clock_out));
  const late = deviation(x.clock_in, x.shifts?.starts_at, tol);
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-card p-3 text-sm ${x.auto_closed ? "border-destructive" : ""}`}>
      <span className="w-40 font-medium">{name}</span>
      <span className="w-28 text-muted-foreground">{new Date(x.clock_in).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" })}</span>
      {edit ? <>
        <Input type="datetime-local" className="h-8 w-52" value={a} onChange={(e) => setA(e.target.value)} />
        <Input type="datetime-local" className="h-8 w-52" value={b} onChange={(e) => setB(e.target.value)} />
        <Button size="sm" onClick={async () => {
          const { data: u } = await supabase.auth.getUser();
          const { error } = await supabase.from("time_entries").update({ clock_in: new Date(a).toISOString(), clock_out: b ? new Date(b).toISOString() : null, auto_closed: false, out_method: b ? "manual" : null, edited_by: u.user?.id ?? null }).eq("id", x.id);
          if (error) { toast.error(error.message); return; }
          setEdit(false); onSaved();
        }}>Salva</Button>
        <Button size="sm" variant="ghost" onClick={() => setEdit(false)}>Annulla</Button>
      </> : <>
        <span>Entrata <b>{hm(x.clock_in)}</b> <span className="text-xs text-muted-foreground">({METHOD[x.in_method] ?? x.in_method})</span>{late != null && <span className="ml-1 text-xs text-destructive">{late > 0 ? `+${late}′` : `${late}′`}</span>}</span>
        <span>Uscita <b>{hm(x.clock_out)}</b> {x.out_method && <span className={`text-xs ${x.auto_closed ? "text-destructive" : "text-muted-foreground"}`}>({METHOD[x.out_method] ?? x.out_method})</span>}</span>
        {x.shifts && <span className="text-xs text-muted-foreground">Turno {hm(x.shifts.starts_at)}–{hm(x.shifts.ends_at)}</span>}
        {x.clock_out && <span className="tabular-nums">{fmtMin(minutesBetween(x.clock_in, x.clock_out))}</span>}
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => setEdit(true)}>Correggi</Button>
      </>}
    </div>
  );
}

function Settings({ locId, cfg, hasPin, onSaved }: { locId: string; cfg: ClockSettings; hasPin: boolean; onSaved: () => void }) {
  const [s, setS] = useState(cfg);
  const [pin, setPin] = useState("");
  const num = (k: keyof ClockSettings, label: string, hint: string, min: number, max: number) => (
    <label className="flex flex-col gap-1 text-xs text-muted-foreground">{label}
      <Input type="number" min={min} max={max} value={s[k] as number} onChange={(e) => setS({ ...s, [k]: Number(e.target.value) })} />
      <span>{hint}</span></label>
  );
  return (
    <section className="space-y-4 rounded-xl border bg-card p-5">
      <h2 className="font-display text-xl">Regole del marcatempo</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {num("qr_seconds", "Cambio QR ogni (secondi)", "Più basso = più sicuro", 15, 600)}
        {num("auto_close_hours", "Uscita automatica dopo (ore)", "Usa la fine turno pianificata", 2, 24)}
        {num("tolerance_min", "Tolleranza (minuti)", "Oltre, l'orario è segnalato", 0, 120)}
      </div>
      <label className="flex items-center gap-2 text-sm"><Switch checked={s.pin_fallback} onCheckedChange={(v) => setS({ ...s, pin_fallback: v })} />Permetti la timbratura con PIN sul tablet (per chi non ha il telefono)</label>
      <Button onClick={async () => {
        const v = { qr_seconds: Math.min(600, Math.max(15, s.qr_seconds)), auto_close_hours: Math.min(24, Math.max(2, s.auto_close_hours)), tolerance_min: Math.min(120, Math.max(0, s.tolerance_min)), pin_fallback: s.pin_fallback };
        const { error } = await supabase.from("locations").update({ clock_settings: v }).eq("id", locId);
        if (error) toast.error(error.message); else { toast.success("Regole salvate"); onSaved(); }
      }}>Salva regole</Button>
      <div className="border-t pt-4">
        <p className="text-sm font-semibold">PIN di sblocco totem {hasPin ? <span className="font-normal text-muted-foreground">(impostato)</span> : <span className="font-normal text-destructive">(non impostato)</span>}</p>
        <p className="text-xs text-muted-foreground">Serve per attivare e chiudere la modalità marcatempo sul tablet. Condividilo solo con titolare, manager e responsabili.</p>
        <div className="mt-2 flex gap-2">
          <Input type="password" inputMode="numeric" maxLength={4} placeholder="4 cifre" className="w-32" value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, ""))} />
          <Button variant="outline" onClick={async () => {
            const { error } = await supabase.rpc("set_kiosk_pin", { p_location: locId, p_pin: pin });
            if (error) toast.error(error.message); else { toast.success("PIN di sblocco salvato"); setPin(""); onSaved(); }
          }}>Salva PIN</Button>
        </div>
      </div>
    </section>
  );
}
