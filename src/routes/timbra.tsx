import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { punchMessage, type PunchResult } from "@/lib/clock";

export const Route = createFileRoute("/timbra")({
  validateSearch: (s: Record<string, unknown>) => ({ d: String(s["d"] ?? ""), c: String(s["c"] ?? "") }),
  head: () => ({
    meta: [
      { title: "Timbratura — Turni & Ferie" },
      { name: "description", content: "Registra entrata o uscita dal QR del locale." },
      { property: "og:title", content: "Timbratura — Turni & Ferie" },
      { property: "og:description", content: "Registra entrata o uscita dal QR del locale." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Scan,
});

function Scan() {
  const { d, c } = Route.useSearch();
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const [res, setRes] = useState<{ ok: boolean; text: string } | null>(null);
  const done = useRef(false);

  useEffect(() => {
    if (loading) return;
    if (!user) { sessionStorage.setItem("scan_return", `/timbra?d=${encodeURIComponent(d)}&c=${encodeURIComponent(c)}`); navigate({ to: "/auth", replace: true }); return; }
    if (done.current) return;
    done.current = true;
    supabase.rpc("clock_scan", { p_device: d, p_code: c }).then(({ data, error }) => {
      if (error) setRes({ ok: false, text: error.message });
      else setRes({ ok: true, text: punchMessage(data as unknown as PunchResult) });
    });
  }, [loading, user, d, c, navigate]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-6 text-center">
      {!res && <p className="text-muted-foreground">Registrazione in corso…</p>}
      {res && <div className={`w-full max-w-md rounded-2xl p-8 font-display text-2xl ${res.ok ? "bg-primary text-primary-foreground" : "bg-destructive text-destructive-foreground"}`}>{res.text}</div>}
      {res && <Button asChild variant="outline"><Link to="/me">Vai alla mia area personale</Link></Button>}
    </div>
  );
}
