import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable/index";
import { useAuth } from "@/hooks/useAuth";
import { landingPath } from "@/lib/landing";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/invito")({
  validateSearch: (s: Record<string, unknown>) => ({ token: String(s["token"] ?? "") }),
  head: () => ({
    meta: [
      { title: "Invito al ristorante — Turni & Ferie" },
      { name: "description", content: "Accetta l'invito per consultare turni e ferie del tuo ristorante." },
      { property: "og:title", content: "Invito al ristorante — Turni & Ferie" },
      { property: "og:description", content: "Accetta l'invito per consultare turni e ferie del tuo ristorante." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Invite,
});

type Preview = { email: string; role: string; tenant_name: string; status: string; expired: boolean; has_account: boolean };
const ROLE: Record<string, string> = { manager: "manager", responsabile: "responsabile", employee: "dipendente", owner: "titolare" };

function Invite() {
  const { token } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [err, setErr] = useState<string | null>(null);
  const [inv, setInv] = useState<Preview | null | undefined>(undefined);
  const [pw, setPw] = useState(""), [busy, setBusy] = useState(false), [sent, setSent] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    if (!token) { setInv(null); return; }
    sessionStorage.setItem("invite_token", token);
    (supabase.rpc as unknown as (f: string, a: object) => Promise<{ data: Preview[] | null }>)("invitation_preview", { p_token: token })
      .then(({ data }) => setInv(data?.[0] ?? null));
  }, [token]);

  useEffect(() => {
    if (loading || !token || !user || done.current) return;
    done.current = true;
    supabase.rpc("accept_invitation", { p_token: token }).then(async ({ error }) => {
      sessionStorage.removeItem("invite_token");
      if (error) { setErr(error.message); return; }
      toast.success("Benvenuto! Sei collegato al ristorante.");
      navigate({ to: await landingPath(), replace: true });
    });
  }, [loading, user, token, navigate]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!inv) return;
    setBusy(true);
    const r = inv.has_account
      ? await supabase.auth.signInWithPassword({ email: inv.email, password: pw })
      : await supabase.auth.signUp({ email: inv.email, password: pw, options: { emailRedirectTo: `${window.location.origin}/invito?token=${token}` } });
    setBusy(false);
    if (r.error) { toast.error(inv.has_account ? "Password non corretta" : r.error.message); return; }
    if (!inv.has_account && !r.data.session) setSent(true);
  }
  async function google() {
    const r = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin });
    if (r.error) toast.error("Accesso con Google non riuscito");
  }

  const box = (c: React.ReactNode) => (
    <main className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-xl border bg-card p-8 shadow-sm">{c}</div>
    </main>
  );

  if (err) return box(<><h1 className="font-display text-2xl">Invito</h1><p className="mt-3 text-sm text-destructive">{err}</p>
    <Button className="mt-4" variant="outline" onClick={() => { done.current = false; setErr(null); supabase.auth.signOut(); }}>Entra con un altro account</Button></>);
  if (user || loading || inv === undefined) return box(<p className="text-center text-sm text-muted-foreground">Collegamento al ristorante…</p>);
  if (!inv || inv.status !== "pending" || inv.expired) return box(<><h1 className="font-display text-2xl">Invito non valido</h1>
    <p className="mt-3 text-sm text-muted-foreground">{inv?.expired ? "Questo invito è scaduto." : inv ? "Questo invito è già stato usato o annullato." : "Il link non è corretto."} Chiedi al tuo responsabile di inviartene uno nuovo.</p></>);
  if (sent) return box(<><h1 className="font-display text-2xl">Ultimo passo</h1>
    <p className="mt-3 text-sm text-muted-foreground">Ti abbiamo mandato un'email a <b>{inv.email}</b>. Apri il link che contiene per confermare l'indirizzo: entrerai direttamente in {inv.tenant_name}.</p></>);

  return box(<>
    <p className="text-sm text-muted-foreground">Sei stato invitato a</p>
    <h1 className="font-display text-3xl text-foreground">{inv.tenant_name}</h1>
    <p className="mt-1 text-sm text-muted-foreground">come <b>{ROLE[inv.role] ?? inv.role}</b></p>
    <form onSubmit={submit} className="mt-6 space-y-4">
      <div className="space-y-1.5"><Label htmlFor="email">Email</Label>
        <Input id="email" type="email" value={inv.email} readOnly disabled /></div>
      <div className="space-y-1.5"><Label htmlFor="pw">{inv.has_account ? "La tua password" : "Scegli una password"}</Label>
        <Input id="pw" type="password" required minLength={6} autoFocus value={pw} onChange={(e) => setPw(e.target.value)}
          placeholder={inv.has_account ? "" : "Almeno 6 caratteri"} autoComplete={inv.has_account ? "current-password" : "new-password"} /></div>
      <Button type="submit" className="w-full" disabled={busy}>{inv.has_account ? "Accedi e accetta l'invito" : "Crea account e accetta"}</Button>
    </form>
    <div className="my-4 text-center text-xs text-muted-foreground">oppure</div>
    <Button type="button" variant="outline" className="w-full" onClick={google}>Continua con Google</Button>
    <p className="mt-3 text-center text-xs text-muted-foreground">Con Google usa l'account di {inv.email}.</p>
  </>);
}
