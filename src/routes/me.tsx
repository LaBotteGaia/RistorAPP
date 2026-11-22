import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Download, Menu, QrCode } from "lucide-react";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { AppShell } from "@/components/app/AppShell";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { CONTRACT_KINDS, vacationYear } from "@/lib/presets";
import { fmtMin, hm, minutesBetween } from "@/lib/clock";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Tenant } from "@/routes/wizard";

export const Route = createFileRoute("/me")({
  head: () => ({
    meta: [
      { title: "Area personale — Turni & Ferie" },
      { name: "description", content: "Le tue timbrature, ferie e permessi, il tuo PIN e i tuoi documenti." },
      { property: "og:title", content: "Area personale — Turni & Ferie" },
      { property: "og:description", content: "Le tue timbrature, ferie e permessi, il tuo PIN e i tuoi documenti." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <AppShell title="Area personale">{(t) => <Me tenant={t} />}</AppShell>,
});

const fd = (d: string) => new Date(d).toLocaleDateString("it-IT", { weekday: "short", day: "numeric", month: "short" });
const h = (c: number) => (c / 100).toLocaleString("it-IT", { maximumFractionDigits: 2 });
const STATUS: Record<string, string> = { proposed: "In attesa", agreed: "Approvata", rejected: "Rifiutata", cancelled: "Annullata" };

function Me({ tenant }: { tenant: Tenant }) {
  const qc = useQueryClient();
  const [tab, setTab] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const year = vacationYear(tenant.vacation_year_start_month);
  const q = useQuery({
    queryKey: ["me", tenant.id],
    queryFn: async () => {
      const { data: u } = await supabase.auth.getUser();
      const emp = (await must(supabase.from("employees").select("id,full_name,exempt_from_clock,pin_hash").eq("tenant_id", tenant.id).eq("user_id", u.user?.id ?? "").limit(1)))[0] ?? null;
      if (!emp) return { emp: null };
      const today = new Date().toISOString().slice(0, 10);
      const [contract, entries, reqs, led, docs, shifts] = await Promise.all([
        must(supabase.rpc("my_contract")),
        must(supabase.from("time_entries").select("id,clock_in,clock_out,auto_closed,shifts(starts_at,ends_at)").eq("employee_id", emp.id).order("clock_in", { ascending: false }).limit(60)),
        must(supabase.from("leave_requests").select("id,kind,status,start_date,end_date,debit_centihours").eq("employee_id", emp.id).order("start_date", { ascending: false }).limit(50)),
        must(supabase.from("leave_ledger").select("leave_kind,kind,amount_centihours,note,created_at").eq("employee_id", emp.id).eq("vacation_year", year).order("created_at", { ascending: false })),
        must(supabase.from("employee_documents").select("id,name,category,path,created_at").eq("employee_id", emp.id).order("created_at", { ascending: false })),
        supabase.from("shifts").select("id,starts_at,ends_at,service_date").eq("employee_id", emp.id).gte("service_date", today).neq("status", "cancelled").order("starts_at").limit(14).then((r) => r.data ?? []),
      ]);
      return { emp, contract: contract[0] ?? null, entries, reqs, led, docs, shifts };
    },
  });
  const reload = () => qc.invalidateQueries({ queryKey: ["me", tenant.id] });
  const d = q.data;
  if (!d) return <p className="text-muted-foreground">Caricamento…</p>;
  if (!d.emp) return <p className="text-muted-foreground">Il tuo account non è ancora collegato a una scheda del personale. Chiedi al titolare di inviarti l'invito dalla tua scheda in anagrafica.</p>;
  const bal = (k: string) => d.led!.filter((l) => l.leave_kind === k).reduce((s, l) => s + l.amount_centihours, 0);
  const weekStart = (() => { const x = new Date(); x.setHours(0, 0, 0, 0); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; })();
  const weekMin = d.entries!.filter((e) => new Date(e.clock_in) >= weekStart && e.clock_out).reduce((s, e) => s + minutesBetween(e.clock_in, e.clock_out!), 0);
  const open = d.entries!.find((e) => !e.clock_out);
  const sections = [...(d.emp.exempt_from_clock ? [] : [{ v: "presenze", l: "Presenze" }]), { v: "turni", l: "Turni" }, { v: "ferie", l: "Ferie e permessi" }, { v: "profilo", l: "Profilo e PIN" }, { v: "documenti", l: "Documenti" }];
  const cur = tab ?? (d.emp.exempt_from_clock ? "ferie" : "presenze");

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="rounded-xl border bg-card p-4 sm:p-5">
        <p className="font-display text-xl sm:text-2xl">Ciao, {d.emp.full_name}</p>
        {!d.emp.exempt_from_clock && <p className="mt-1 text-sm text-muted-foreground">{open ? <>In servizio dalle <b className="text-foreground">{hm(open.clock_in)}</b></> : "Non in servizio"} · questa settimana {fmtMin(weekMin)}</p>}
        {!d.emp.exempt_from_clock && <p className="mt-3 flex items-center gap-2 text-sm"><QrCode className="h-4 w-4 text-primary" />Per timbrare inquadra con la fotocamera il QR sul tablet del locale.</p>}
        {!d.emp.pin_hash && !d.emp.exempt_from_clock && <p className="mt-2 text-sm text-destructive">Imposta il tuo PIN nella scheda "Profilo": ti serve se dimentichi il telefono.</p>}
      </div>

      <Tabs value={cur} onValueChange={setTab}>
        <div className="flex items-center gap-3 sm:hidden">
          <p className="mr-auto font-display text-xl">{sections.find((s) => s.v === cur)?.l}</p>
          <Sheet open={menu} onOpenChange={setMenu}>
            <SheetTrigger asChild><Button variant="outline" size="sm" className="shrink-0"><Menu className="mr-1 h-4 w-4" />Sezioni</Button></SheetTrigger>
            <SheetContent side="bottom" className="rounded-t-xl">
              <SheetHeader><SheetTitle className="font-display">La mia area</SheetTitle></SheetHeader>
              <nav className="mt-4 flex flex-col gap-1 pb-4">
                {sections.map((s) => <button key={s.v} onClick={() => { setTab(s.v); setMenu(false); }} className={`rounded-md px-3 py-3 text-left text-base ${s.v === cur ? "bg-primary text-primary-foreground" : "hover:bg-muted"}`}>{s.l}</button>)}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
        <TabsList className="hidden w-full flex-wrap sm:flex">
          {!d.emp.exempt_from_clock && <TabsTrigger value="presenze">Presenze</TabsTrigger>}
          <TabsTrigger value="turni">Turni</TabsTrigger>
          <TabsTrigger value="ferie">Ferie e permessi</TabsTrigger>
          <TabsTrigger value="profilo">Profilo</TabsTrigger>
          <TabsTrigger value="documenti">Documenti</TabsTrigger>
        </TabsList>

        <TabsContent value="presenze" className="space-y-2">
          {d.entries!.length === 0 && <p className="text-sm text-muted-foreground">Nessuna timbratura ancora.</p>}
          {d.entries!.map((e) => {
            const sh = e.shifts as { starts_at: string; ends_at: string } | null;
            return (
              <div key={e.id} className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border bg-card p-3 text-sm sm:flex sm:flex-wrap sm:items-center">
                <span className="col-span-2 font-medium sm:w-28">{fd(e.clock_in)}</span>
                <span>Entrata <b>{hm(e.clock_in)}</b></span>
                <span>Uscita <b>{hm(e.clock_out)}</b>{e.auto_closed && <span className="ml-1 text-xs text-destructive">(automatica)</span>}</span>
                {e.clock_out && <span className="text-muted-foreground">{fmtMin(minutesBetween(e.clock_in, e.clock_out))}</span>}
                {sh && <span className="col-span-2 text-xs sm:ml-auto text-muted-foreground">Turno {hm(sh.starts_at)}–{hm(sh.ends_at)}</span>}
              </div>
            );
          })}
        </TabsContent>

        <TabsContent value="turni" className="space-y-2">
          {d.shifts!.length === 0 && <p className="text-sm text-muted-foreground">Nessun turno pubblicato nei prossimi giorni.</p>}
          {d.shifts!.map((s) => <div key={s.id} className="flex gap-4 rounded-lg border bg-card p-3 text-sm"><span className="w-28 font-medium">{fd(s.service_date)}</span><span>Entrata <b>{hm(s.starts_at)}</b></span></div>)}
        </TabsContent>

        <TabsContent value="ferie" className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg border bg-card p-3 sm:p-4"><p className="text-xs text-muted-foreground">Ferie residue {year}</p><p className="font-display text-2xl">{h(bal("ferie"))} h</p></div>
            <div className="rounded-lg border bg-card p-4"><p className="text-xs text-muted-foreground">Permessi residui</p><p className="font-display text-2xl">{h(bal("permesso"))} h</p></div>
          </div>
          <LeaveForm tenantId={tenant.id} empId={d.emp.id} onDone={reload} />
          <h3 className="font-display text-lg">Le mie richieste</h3>
          {d.reqs!.length === 0 && <p className="text-sm text-muted-foreground">Nessuna richiesta.</p>}
          {d.reqs!.map((r) => <div key={r.id} className="flex flex-wrap gap-3 rounded-lg border bg-card p-3 text-sm"><span className="font-medium capitalize">{r.kind}</span><span>{fd(r.start_date)} – {fd(r.end_date)}</span><span>{h(r.debit_centihours)} h</span><span className="ml-auto rounded-full bg-muted px-2 text-xs leading-5">{STATUS[r.status] ?? r.status}</span></div>)}
          <h3 className="font-display text-lg">Movimenti del monte ore</h3>
          {d.led!.map((l, i) => <div key={i} className="flex flex-wrap gap-x-3 border-b py-1.5 text-sm"><span className="w-24 text-muted-foreground">{new Date(l.created_at).toLocaleDateString("it-IT")}</span><span className="capitalize">{l.leave_kind}</span><span className="text-muted-foreground">{l.note}</span><span className="ml-auto tabular-nums">{l.amount_centihours > 0 ? "+" : ""}{h(l.amount_centihours)} h</span></div>)}
        </TabsContent>

        <TabsContent value="profilo" className="space-y-4">
          <div className="rounded-lg border bg-card p-4 text-sm">
            <p className="font-display text-lg">Il mio contratto</p>
            {d.contract ? <p className="mt-1">{CONTRACT_KINDS.find((k) => k.value === d.contract!.kind)?.label ?? d.contract.kind}{d.contract.weekly_contract_minutes != null && ` · ${h(d.contract.weekly_contract_minutes * 100 / 60)} h a settimana`} · dal {d.contract.valid_from ? new Date(d.contract.valid_from).toLocaleDateString("it-IT") : "—"}{d.contract.valid_to && ` al ${new Date(d.contract.valid_to).toLocaleDateString("it-IT")}`}</p> : <p className="text-muted-foreground">Nessun contratto registrato.</p>}
            {d.emp.exempt_from_clock && <p className="mt-1 text-muted-foreground">Accordo a forfait: non devi timbrare.</p>}
          </div>
          {!d.emp.exempt_from_clock && <PinForm has={!!d.emp.pin_hash} onDone={reload} />}
        </TabsContent>

        <TabsContent value="documenti" className="space-y-2">
          {d.docs!.length === 0 && <p className="text-sm text-muted-foreground">Nessun documento caricato dall'ufficio personale.</p>}
          {d.docs!.map((x) => (
            <div key={x.id} className="flex items-center gap-3 rounded-lg border bg-card p-3 text-sm">
              <div className="mr-auto min-w-0"><p className="truncate font-medium">{x.name}</p><p className="text-xs capitalize text-muted-foreground">{x.category} · {new Date(x.created_at).toLocaleDateString("it-IT")}</p></div>
              <Button size="sm" variant="outline" onClick={() => openDoc(x.path)}><Download className="mr-1 h-4 w-4" />Scarica</Button>
            </div>
          ))}
        </TabsContent>
      </Tabs>
    </div>
  );
}

export async function openDoc(path: string) {
  const { data, error } = await supabase.storage.from("hr-docs").createSignedUrl(path, 120);
  if (error || !data) { toast.error(error?.message ?? "Documento non disponibile"); return; }
  window.open(data.signedUrl, "_blank");
}

function PinForm({ has, onDone }: { has: boolean; onDone: () => void }) {
  const [a, setA] = useState(""), [b, setB] = useState("");
  return (
    <form className="space-y-3 rounded-lg border bg-card p-4" onSubmit={async (e) => {
      e.preventDefault();
      if (!/^\d{4}$/.test(a)) { toast.error("Il PIN deve avere 4 cifre"); return; }
      if (a !== b) { toast.error("I due PIN non coincidono"); return; }
      const { error } = await supabase.rpc("set_my_pin", { p_pin: a });
      if (error) { toast.error(error.message); return; }
      toast.success("PIN salvato"); setA(""); setB(""); onDone();
    }}>
      <p className="font-display text-lg">PIN per il tablet del locale</p>
      <p className="text-sm text-muted-foreground">{has ? "Hai già un PIN: puoi cambiarlo qui." : "Ti serve per timbrare se non hai il telefono."} Non usare date di nascita facili da indovinare.</p>
      <div className="grid gap-2 sm:flex sm:flex-wrap">
        <Input type="password" inputMode="numeric" maxLength={4} placeholder="Nuovo PIN" className="w-full sm:w-32" value={a} onChange={(e) => setA(e.target.value.replace(/\D/g, ""))} />
        <Input type="password" inputMode="numeric" maxLength={4} placeholder="Ripeti PIN" className="w-full sm:w-32" value={b} onChange={(e) => setB(e.target.value.replace(/\D/g, ""))} />
        <Button type="submit">Salva PIN</Button>
      </div>
    </form>
  );
}

function LeaveForm({ tenantId, empId, onDone }: { tenantId: string; empId: string; onDone: () => void }) {
  const today = new Date().toISOString().slice(0, 10);
  const [kind, setKind] = useState<"ferie" | "permesso">("ferie");
  const [from, setFrom] = useState(today), [to, setTo] = useState(today), [hours, setHours] = useState("8");
  return (
    <form className="grid gap-3 rounded-lg border bg-card p-4 sm:grid-cols-5" onSubmit={async (e) => {
      e.preventDefault();
      const c = Math.round(Number(hours.replace(",", ".")) * 100);
      if (!(c > 0)) { toast.error("Indica le ore"); return; }
      const { error } = await supabase.from("leave_requests").insert({ tenant_id: tenantId, employee_id: empId, kind, start_date: from, end_date: to < from ? from : to, debit_centihours: c, status: "proposed", source: "manual" } as never);
      if (error) { toast.error(error.message); return; }
      toast.success("Richiesta inviata al responsabile"); onDone();
    }}>
      <p className="font-display text-lg sm:col-span-5">Nuova richiesta</p>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">Tipo
        <select className="h-10 rounded-md border bg-background px-2 text-sm text-foreground" value={kind} onChange={(e) => setKind(e.target.value as "ferie" | "permesso")}><option value="ferie">Ferie</option><option value="permesso">Permesso</option></select></label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">Dal<Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">Al<Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      <label className="flex flex-col gap-1 text-xs text-muted-foreground">Ore totali<Input inputMode="decimal" value={hours} onChange={(e) => setHours(e.target.value)} /></label>
      <Button type="submit" className="self-end">Invia richiesta</Button>
    </form>
  );
}
