import { useState } from "react";
import { Delete } from "lucide-react";
import { cn } from "@/lib/utils";

/** Tastierino a 4 cifre a tasti grandi, pensato per il tablet del locale. */
export function PinPad({ title, onSubmit, onCancel, busy }: { title: string; onSubmit: (pin: string) => void | Promise<void>; onCancel?: () => void; busy?: boolean }) {
  const [pin, setPin] = useState("");
  const press = async (d: string) => {
    if (busy) return;
    const next = (pin + d).slice(0, 4);
    setPin(next);
    if (next.length === 4) { await onSubmit(next); setPin(""); }
  };
  return (
    <div className="mx-auto w-full max-w-xs space-y-5 text-center">
      <p className="font-display text-2xl text-foreground">{title}</p>
      <div className="flex justify-center gap-3" aria-label="PIN inserito">
        {[0, 1, 2, 3].map((i) => <span key={i} className={cn("h-4 w-4 rounded-full border-2 border-primary", i < pin.length && "bg-primary")} />)}
      </div>
      <div className="grid grid-cols-3 gap-3">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" onClick={() => press(d)} className="h-16 rounded-xl border bg-card text-2xl font-semibold text-foreground active:bg-muted">{d}</button>
        ))}
        <button type="button" onClick={onCancel} className="h-16 rounded-xl text-sm text-muted-foreground">{onCancel ? "Annulla" : ""}</button>
        <button type="button" onClick={() => press("0")} className="h-16 rounded-xl border bg-card text-2xl font-semibold text-foreground active:bg-muted">0</button>
        <button type="button" aria-label="Cancella" onClick={() => setPin(pin.slice(0, -1))} className="flex h-16 items-center justify-center rounded-xl text-muted-foreground"><Delete className="h-6 w-6" /></button>
      </div>
    </div>
  );
}
