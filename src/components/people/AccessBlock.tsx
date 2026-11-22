import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, FileText, Mail, MessageCircle, Trash2, Upload, X } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { openDoc } from "@/routes/me";

type Emp = { id: string; full_name: string; email: string | null; exempt_from_clock: boolean; pin_hash: string | null; user_id: string | null };
const ROLES = [["employee", "Lavoratore"], ["responsabile", "Responsabile di reparto"], ["manager", "Manager"]] as const;
const CATS = [["contratto", "Contratto"], ["busta_paga", "Busta paga"], ["comunicazione", "Comunicazione HR"], ["altro", "Altro"]] as const;

/** Accesso all'app, marcatempo e documenti di una persona, dalla sua scheda in anagrafica. */
export function AccessBlock({ tenantId, e, onChanged }: { tenantId: string; e: Emp; onChanged: () => void }) {
  const qc = useQueryClient();
  const key = ["access-block", e.id];
  const q = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [inv, wgs, docs, tn] = await Promise.all([
        must(supabase.from("tenant_invitations").select("id,email,role,token,status,expires_at").eq("employee_id", e.id).eq("status", "pending").order("created_at", { ascending: false })),
        must(supabase.from("work_groups").select("id,name").eq("tenant_id", tenantId).order("sort_order")),
        must(supabase.from("employee_documents").select("id,name,category,path,created_at").eq("employee_id", e.id).order("created_at", { ascending: false })),
        must(supabase.from("tenants").select("name").eq("id", tenantId)),
      ]);
      return { inv, wgs, docs, tenantName: tn[0]?.name ?? "" };
    },
  });
  const reload = () => { qc.invalidateQueries({ queryKey: key }); onChanged(); };
  const [email, setEmail] = useState(e.email ?? "");
  const [role, setRole] = useState<(typeof ROLES)[number][0]>("employee");
  const [groups, setGroups] = useState<string[]>([]);
  const [pin, setPin] = useState("");
  const [cat, setCat] = useState<string>("contratto");
  const [busy, setBusy] = useState(false);
  const d = q.data;
  const link = (t: string) => `${window.location.origin}/invito?token=${t}`;
  const msg = (t: string) => `Ciao ${e.full_name.split(" ")[0]}! Ti ho attivato l'accesso all'app di ${d?.tenantName}: potrai timbrare le presenze, vedere i tuoi turni e chiedere ferie e permessi. Apri questo link e scegli una password: ${link(t)}`;
  const saveEmail = async () => { const v = email.trim().toLowerCase() || null; if (v !== e.email) { await must(supabase.from("employees").update({ email: v }).eq("id", e.id)); onChanged(); } };
  const pending = d?.inv[0];

  return (
    <div className="mt-4 grid gap-4 md:grid-cols-2">
      <div className="space-y-3 rounded-lg border p-3">
        <p className="text-sm font-semibold">Accesso all'app</p>
        {e.user_id ? <p className="text-sm text-primary">Ha già accesso all'app con il proprio account.</p> : <>
          <Input type="email" placeholder="email della persona" value={email} onChange={(x) => setEmail(x.target.value)} onBlur={saveEmail} />
          {pending ? (
            <div className="space-y-2 text-sm">
              <p className="text-muted-foreground">Invito in attesa per <b className="text-foreground">{pending.email}</b> · scade il {new Date(pending.expires_at).toLocaleDateString("it-IT")}</p>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(msg(pending.token))}`, "_blank")}><MessageCircle className="mr-1 h-3.5 w-3.5" />WhatsApp</Button>
                <Button size="sm" variant="outline" onClick={() => { window.location.href = `mailto:${pending.email}?subject=${encodeURIComponent(`Accesso a ${d?.tenantName}`)}&body=${encodeURIComponent(msg(pending.token))}`; }}><Mail className="mr-1 h-3.5 w-3.5" />Email</Button>
                <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(link(pending.token)); toast.success("Link copiato"); }}><Copy className="mr-1 h-3.5 w-3.5" />Copia link</Button>
                <Button size="sm" variant="ghost" aria-label="Annulla invito" onClick={async () => { await must(supabase.from("tenant_invitations").update({ status: "cancelled" }).eq("id", pending.id)); reload(); }}><X className="h-4 w-4" /></Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <select aria-label="Ruolo nell'app" className="h-9 w-full rounded-md border bg-background px-2 text-sm" value={role} onChange={(x) => setRole(x.target.value as typeof role)}>
                {ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
              {role === "responsabile" && <div className="flex flex-wrap gap-3 text-sm">{d?.wgs.map((g) => <label key={g.id} className="flex items-center gap-1"><input type="checkbox" checked={groups.includes(g.id)} onChange={() => setGroups((s) => s.includes(g.id) ? s.filter((x) => x !== g.id) : [...s, g.id])} />{g.name}</label>)}</div>}
              <Button size="sm" disabled={!email.includes("@") || (role === "responsabile" && !groups.length)} onClick={async () => {
                try {
                  await saveEmail();
                  await must(supabase.from("tenant_invitations").insert({ tenant_id: tenantId, email: email.trim().toLowerCase(), role, employee_id: e.id, work_group_ids: role === "responsabile" ? groups : [] }));
                  toast.success("Invito pronto: invialo con WhatsApp o email"); reload();
                } catch (err) { toast.error((err as Error).message); }
              }}>Crea invito</Button>
            </div>
          )}
        </>}
      </div>

      <div className="space-y-3 rounded-lg border p-3">
        <p className="text-sm font-semibold">Marcatempo</p>
        <label className="flex items-center gap-2 text-sm"><Switch checked={e.exempt_from_clock} onCheckedChange={async (v) => { await must(supabase.from("employees").update({ exempt_from_clock: v }).eq("id", e.id)); onChanged(); }} />Esente da timbratura (accordo a forfait)</label>
        {!e.exempt_from_clock && <>
          <p className="text-sm text-muted-foreground">PIN personale: {e.pin_hash ? <b className="text-foreground">impostato</b> : "non impostato"} <span className="text-xs">(di solito lo sceglie la persona dalla sua area)</span></p>
          <div className="flex flex-wrap gap-2">
            <Input type="password" inputMode="numeric" maxLength={4} placeholder="4 cifre" className="h-9 w-28" value={pin} onChange={(x) => setPin(x.target.value.replace(/\D/g, ""))} />
            <Button size="sm" variant="outline" onClick={async () => { const { error } = await supabase.rpc("set_employee_pin", { p_employee: e.id, p_pin: pin }); if (error) toast.error(error.message); else { toast.success("PIN impostato"); setPin(""); onChanged(); } }}>Imposta</Button>
            {e.pin_hash && <Button size="sm" variant="ghost" onClick={async () => { await supabase.rpc("set_employee_pin", { p_employee: e.id, p_pin: null as unknown as string }); onChanged(); }}>Azzera</Button>}
          </div>
        </>}
      </div>

      <div className="space-y-2 rounded-lg border p-3 md:col-span-2">
        <p className="text-sm font-semibold">Documenti personali <span className="font-normal text-muted-foreground">(li vede solo questa persona e i manager)</span></p>
        {d?.docs.map((x) => (
          <div key={x.id} className="flex items-center gap-2 text-sm">
            <FileText className="h-4 w-4 text-primary" /><button className="mr-auto text-left underline-offset-2 hover:underline" onClick={() => openDoc(x.path)}>{x.name}</button>
            <span className="text-xs text-muted-foreground">{CATS.find((c) => c[0] === x.category)?.[1]} · {new Date(x.created_at).toLocaleDateString("it-IT")}</span>
            <Button size="icon" variant="ghost" aria-label="Elimina documento" onClick={async () => { if (!confirm("Eliminare il documento?")) return; await supabase.storage.from("hr-docs").remove([x.path]); await must(supabase.from("employee_documents").delete().eq("id", x.id)); reload(); }}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="flex flex-wrap items-center gap-2">
          <select aria-label="Tipo di documento" className="h-9 rounded-md border bg-background px-2 text-sm" value={cat} onChange={(x) => setCat(x.target.value)}>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <label className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-md border px-3 text-sm hover:bg-muted"><Upload className="h-4 w-4" />{busy ? "Caricamento…" : "Carica PDF"}
            <input type="file" accept="application/pdf,image/*" className="hidden" disabled={busy} onChange={async (x) => {
              const f = x.target.files?.[0]; x.target.value = ""; if (!f) return;
              setBusy(true);
              const path = `${tenantId}/${e.id}/${Date.now()}-${f.name.replace(/[^\w.-]+/g, "_")}`;
              const up = await supabase.storage.from("hr-docs").upload(path, f, { contentType: f.type });
              if (up.error) { toast.error(up.error.message); setBusy(false); return; }
              const { error } = await supabase.from("employee_documents").insert({ tenant_id: tenantId, employee_id: e.id, name: f.name, category: cat, path });
              setBusy(false);
              if (error) toast.error(error.message); else { toast.success("Documento caricato"); reload(); }
            }} /></label>
        </div>
      </div>
    </div>
  );
}
