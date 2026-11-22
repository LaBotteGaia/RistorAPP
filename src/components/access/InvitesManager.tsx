import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { toast } from "sonner";
import { Copy, MessageCircle, Mail, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { must } from "@/lib/db";

const ROLES = [
  { v: "manager", l: "Manager — vede e gestisce tutto" },
  { v: "responsabile", l: "Responsabile — turni dei propri reparti" },
  { v: "employee", l: "Dipendente — i propri turni" },
] as const;
type Role = (typeof ROLES)[number]["v"];
const roleLabel = (r: string) => (r === "owner" ? "Titolare" : ROLES.find((x) => x.v === r)?.l.split(" —")[0] ?? r);

export function InvitesManager({ tenantId, tenantName }: { tenantId: string; tenantName: string }) {
  const qc = useQueryClient();
  const q = useQuery({
    queryKey: ["invites", tenantId],
    queryFn: async () => {
      const [inv, emps, wgs, access] = await Promise.all([
        must(supabase.from("tenant_invitations").select("id,email,role,employee_id,work_group_ids,token,status,expires_at").eq("tenant_id", tenantId).order("created_at", { ascending: false })),
        must(supabase.from("employees").select("id,full_name,user_id").eq("tenant_id", tenantId).eq("active", true).order("full_name")),
        must(supabase.from("work_groups").select("id,name").eq("tenant_id", tenantId).order("sort_order")),
        must(supabase.rpc("tenant_access_list", { p_tenant: tenantId })),
      ]);
      return { inv, emps, wgs, access };
    },
  });
  const [email, setEmail] = useState(""), [role, setRole] = useState<Role>("employee"), [emp, setEmp] = useState(""), [groups, setGroups] = useState<string[]>([]);
  const link = (t: string) => `${window.location.origin}/invito?token=${t}`;
  const msg = (t: string) => `Ciao! Sei stato invitato a ${tenantName} per consultare turni e ferie. Accedi o registrati con questa email da qui: ${link(t)}`;
  const reload = () => qc.invalidateQueries({ queryKey: ["invites", tenantId] });

  async function invite(e: React.FormEvent) {
    e.preventDefault();
    try {
      const r = await must(supabase.from("tenant_invitations").insert({ tenant_id: tenantId, email: email.trim().toLowerCase(), role, employee_id: emp || null, work_group_ids: role === "responsabile" ? groups : [] }).select("token").single());
      await navigator.clipboard?.writeText(link(r.token)).catch(() => undefined);
      toast.success("Invito creato: link copiato, invialo all'operatore");
      setEmail(""); setEmp(""); setGroups([]); reload();
    } catch (err) { toast.error((err as Error).message); }
  }
  const d = q.data;
  if (!d) return <p className="text-muted-foreground">Caricamento…</p>;
  const pending = d.inv.filter((i) => i.status === "pending");
  const sel = "h-10 w-full rounded-md border bg-background px-2 text-sm";
  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h2 className="font-display text-xl">Inviti in attesa</h2>
        <p className="text-sm text-muted-foreground">Tutti gli inviti non ancora accettati, anche quelli creati dalle schede in Anagrafica.</p>
        {pending.length === 0 && <p className="text-sm text-muted-foreground">Nessun invito in attesa.</p>}
        {pending.map((i) => (
          <div key={i.id} className="flex flex-wrap items-center gap-2 rounded-lg border bg-card p-3 text-sm">
            <div className="mr-auto"><p className="font-medium">{i.email}</p>
              <p className="text-xs text-muted-foreground">{roleLabel(i.role)}{i.employee_id ? ` · ${d.emps.find((x) => x.id === i.employee_id)?.full_name ?? ""}` : ""} · scade il {new Date(i.expires_at).toLocaleDateString("it-IT")}</p></div>
            <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(link(i.token)); toast.success("Link copiato"); }}><Copy className="mr-1 h-3.5 w-3.5" />Link</Button>
            <Button size="sm" variant="outline" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(msg(i.token))}`, "_blank")}><MessageCircle className="mr-1 h-3.5 w-3.5" />WhatsApp</Button>
            <Button size="sm" variant="outline" onClick={() => { window.location.href = `mailto:${i.email}?subject=${encodeURIComponent(`Invito a ${tenantName}`)}&body=${encodeURIComponent(msg(i.token))}`; }}><Mail className="mr-1 h-3.5 w-3.5" />Email</Button>
            <Button size="sm" variant="ghost" aria-label="Revoca invito" onClick={async () => { await must(supabase.from("tenant_invitations").update({ status: "cancelled" }).eq("id", i.id)); reload(); }}><X className="h-4 w-4" /></Button>
          </div>
        ))}
      </section>

      <form onSubmit={invite} className="space-y-3 rounded-xl border bg-card p-5">
        <h2 className="font-display text-xl">Invita una figura esterna</h2>
        <p className="text-sm text-muted-foreground">Per soci, manager o consulenti senza scheda in anagrafica. I lavoratori si invitano dalla loro scheda in Anagrafica.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input type="email" required placeholder="email@esempio.it" value={email} onChange={(e) => setEmail(e.target.value)} />
          <select className={sel} value={role} onChange={(e) => setRole(e.target.value as Role)}>{ROLES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}</select>
          <select className={sel} value={emp} onChange={(e) => setEmp(e.target.value)}>
            <option value="">Collega alla scheda in anagrafica (facoltativo)</option>
            {d.emps.filter((x) => !x.user_id).map((x) => <option key={x.id} value={x.id}>{x.full_name}</option>)}
          </select>
        </div>
        {role === "responsabile" && <div className="flex flex-wrap gap-4 text-sm"><span className="font-medium">Reparti:</span>
          {d.wgs.map((g) => <label key={g.id} className="flex items-center gap-1.5"><input type="checkbox" checked={groups.includes(g.id)} onChange={() => setGroups((s) => s.includes(g.id) ? s.filter((x) => x !== g.id) : [...s, g.id])} />{g.name}</label>)}</div>}
        <Button type="submit" disabled={role === "responsabile" && groups.length === 0}>Crea invito</Button>
      </form>

      <section className="space-y-2">
        <h2 className="font-display text-xl">Chi ha accesso</h2>
        {d.access.map((a) => (
          <div key={a.user_id} className="flex items-center gap-2 rounded-lg border bg-card p-3 text-sm">
            <div className="mr-auto"><p className="font-medium">{a.employee_name ?? a.email}</p>{a.employee_name && <p className="text-xs text-muted-foreground">{a.email}</p>}</div>
            <span className="rounded-full bg-muted px-2 py-0.5 text-xs">{roleLabel(a.role)}</span>
          </div>
        ))}
      </section>
    </div>
  );
}
