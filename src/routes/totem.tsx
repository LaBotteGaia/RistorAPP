import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import { Lock, Smartphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { PinPad } from "@/components/clock/PinPad";
import { Button } from "@/components/ui/button";
import { punchMessage, type PunchResult } from "@/lib/clock";

export const Route = createFileRoute("/totem")({
  head: () => ({
    meta: [
      { title: "Marcatempo — Turni & Ferie" },
      { name: "description", content: "Postazione di timbratura del locale: inquadra il QR o usa il PIN." },
      { property: "og:title", content: "Marcatempo — Turni & Ferie" },
      { property: "og:description", content: "Postazione di timbratura del locale: inquadra il QR o usa il PIN." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Totem,
});

type Info = { device: string; location: string; tenant: string; qr_seconds: number; pin_fallback: boolean; has_unlock_pin: boolean; code: string; expires_in: number };
type Mode = "qr" | "staff" | "pin" | "unlock" | "activate";

function Totem() {
  const navigate = useNavigate();
  const [token, setToken] = useState<string | null | undefined>(undefined);
  const [active, setActive] = useState(false);
  const [info, setInfo] = useState<Info | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [qr, setQr] = useState(""), [left, setLeft] = useState(0);
  const [mode, setMode] = useState<Mode>("qr");
  const [staff, setStaff] = useState<{ id: string; full_name: string }[]>([]);
  const [who, setWho] = useState<{ id: string; full_name: string } | null>(null);
  const [flash, setFlash] = useState<{ ok: boolean; text: string } | null>(null);
  const [now, setNow] = useState(new Date());

  useEffect(() => { setToken(localStorage.getItem("kiosk_token")); setActive(localStorage.getItem("kiosk_mode") === "1"); }, []);

  const load = useCallback(async () => {
    if (!token) return;
    const { data, error } = await supabase.rpc("kiosk_info", { p_token: token });
    if (error) { setErr(error.message); return; }
    const i = data as unknown as Info;
    setInfo(i); setLeft(i.expires_in); setErr(null);
    setQr(await QRCode.toDataURL(`${window.location.origin}/timbra?d=${i.device}&c=${i.code}`, { margin: 1, width: 520, errorCorrectionLevel: "M" }));
  }, [token]);

  useEffect(() => { if (active) void load(); }, [active, load]);
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => { setNow(new Date()); setLeft((l) => { if (l <= 1) { void load(); return 0; } return l - 1; }); }, 1000);
    return () => clearInterval(t);
  }, [active, load]);
  useEffect(() => { if (!flash) return; const t = setTimeout(() => setFlash(null), 4500); return () => clearTimeout(t); }, [flash]);

  const show = (ok: boolean, text: string) => { setFlash({ ok, text }); setMode("qr"); setWho(null); };

  if (token === undefined) return null;
  if (!token) return (
    <Center>
      <h1 className="font-display text-3xl">Tablet non registrato</h1>
      <p className="max-w-md text-muted-foreground">Accedi come titolare o manager e apri "Marcatempo e presenze" → "Registra questo tablet".</p>
      <Button onClick={() => navigate({ to: "/auth" })}>Accedi</Button>
    </Center>
  );
  if (!active) return (
    <Center>
      {mode === "activate"
        ? <PinPad title="PIN di sblocco totem" onCancel={() => setMode("qr")} onSubmit={async (p) => {
            const { data } = await supabase.rpc("kiosk_unlock", { p_token: token, p_pin: p });
            if (!data) { setErr("PIN non corretto"); return; }
            localStorage.setItem("kiosk_mode", "1"); await supabase.auth.signOut(); setActive(true); setMode("qr"); setErr(null);
          }} />
        : <><h1 className="font-display text-3xl">Modalità totem non attiva</h1>
            <p className="max-w-md text-muted-foreground">Inserisci il PIN di sblocco del locale per trasformare questo tablet nel marcatempo.</p>
            <Button size="lg" onClick={() => setMode("activate")}>Attiva marcatempo</Button></>}
      {err && <p className="text-destructive">{err}</p>}
    </Center>
  );

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-6 text-center">
      <button aria-label="Esci dal totem" onClick={() => setMode("unlock")} className="absolute right-4 top-4 rounded-full p-3 text-muted-foreground hover:bg-muted"><Lock className="h-5 w-5" /></button>
      <div>
        <p className="text-sm font-semibold uppercase tracking-widest text-primary">{info?.tenant} · {info?.location}</p>
        <p className="font-display text-6xl tabular-nums text-foreground">{now.toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" })}</p>
        <p className="text-muted-foreground">{now.toLocaleDateString("it-IT", { weekday: "long", day: "numeric", month: "long" })}</p>
      </div>

      {flash && <div role="status" className={`w-full max-w-xl rounded-2xl p-6 font-display text-2xl ${flash.ok ? "bg-primary text-primary-foreground" : "bg-destructive text-destructive-foreground"}`}>{flash.text}</div>}
      {err && <p className="text-destructive">{err}</p>}

      {mode === "qr" && <>
        <div className="rounded-3xl border bg-card p-5 shadow-sm">
          {qr ? <img src={qr} alt="QR per timbrare" className="h-72 w-72 sm:h-96 sm:w-96" /> : <div className="h-72 w-72" />}
          <p className="mt-2 text-sm text-muted-foreground">Inquadra con la fotocamera del telefono · nuovo codice tra {left}s</p>
        </div>
        {info?.pin_fallback && <Button variant="outline" size="lg" onClick={async () => {
          const { data, error } = await supabase.rpc("kiosk_staff", { p_token: token });
          if (error) { setErr(error.message); return; }
          setStaff(data ?? []); setMode("staff");
        }}><Smartphone className="mr-2 h-5 w-5" />Non hai il telefono? Timbra con il PIN</Button>}
      </>}

      {mode === "staff" && <div className="w-full max-w-2xl space-y-4">
        <p className="font-display text-2xl">Chi sei?</p>
        {staff.length === 0 && <p className="text-muted-foreground">Nessuno ha ancora impostato il PIN personale.</p>}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {staff.map((s) => <button key={s.id} onClick={() => { setWho(s); setMode("pin"); }} className="min-h-16 rounded-xl border bg-card px-3 text-lg text-foreground active:bg-muted">{s.full_name}</button>)}
        </div>
        <Button variant="ghost" onClick={() => setMode("qr")}>Annulla</Button>
      </div>}

      {mode === "pin" && who && <PinPad title={who.full_name} onCancel={() => setMode("qr")} onSubmit={async (p) => {
        const { data, error } = await supabase.rpc("kiosk_pin_punch", { p_token: token, p_employee: who.id, p_pin: p });
        if (error) { show(false, error.message); return; }
        const r = data as unknown as PunchResult;
        show(r.action !== "bad_pin", punchMessage(r));
      }} />}

      {mode === "unlock" && <PinPad title="PIN di sblocco totem" onCancel={() => setMode("qr")} onSubmit={async (p) => {
        const { data } = await supabase.rpc("kiosk_unlock", { p_token: token, p_pin: p });
        if (!data) { show(false, "PIN di sblocco non corretto"); return; }
        localStorage.removeItem("kiosk_mode");
        navigate({ to: "/auth", replace: true });
      }} />}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">{children}</div>;
}
