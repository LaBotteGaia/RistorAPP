import { useState } from "react";
import { toast } from "sonner";
import { Copy, Image as ImageIcon, Mail, MessageCircle, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Crea un JPEG leggero (sfondo bianco) del nodo indicato: ~1.5x per restare leggibile su telefono. */
async function nodeToJpeg(node: HTMLElement): Promise<Blob> {
  const { toJpeg } = await import("html-to-image");
  // Usa un font di sistema sia per misurare sia per disegnare: evita testi sovrapposti
  // dovuti ai web font non incorporati nell'immagine.
  const prev = node.style.cssText;
  node.style.fontFamily = "Arial, Helvetica, sans-serif";
  node.style.background = "#ffffff";
  node.style.color = "#111111";
  node.style.padding = "12px";
  node.style.letterSpacing = "normal";
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    const w = node.scrollWidth, h = node.scrollHeight;
    const ratio = Math.min(2, Math.max(1.3, 1600 / Math.max(w, 1)));
    const url = await toJpeg(node, { quality: 0.85, pixelRatio: ratio, backgroundColor: "#ffffff", width: w, height: h, skipFonts: true,
      style: { maxHeight: "none", overflow: "visible", margin: "0" } });
    return (await fetch(url)).blob();
  } finally { node.style.cssText = prev; }
}

export function ShareBar({ title, getText, getNode, onPrint }: { title: string; getText: () => string; getNode: () => HTMLElement | null; onPrint?: () => void }) {
  const [busy, setBusy] = useState(false);
  const shareImage = async () => {
    const node = getNode();
    if (!node) return;
    setBusy(true);
    try {
      const blob = await nodeToJpeg(node);
      const file = new File([blob], `${title.replace(/[^\w-]+/g, "_")}.jpg`, { type: "image/jpeg" });
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title });
      } else {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(file); a.download = file.name; a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
        toast.success(`Immagine scaricata (${Math.round(blob.size / 1024)} KB): allegala dove vuoi`);
      }
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("Impossibile creare l'immagine");
    } finally { setBusy(false); }
  };
  const text = () => `${title}\n\n${getText()}`;
  return (
    <div className="flex flex-wrap items-center gap-2 print:hidden">
      <span className="text-sm text-muted-foreground">Condividi:</span>
      <Button size="sm" variant="outline" disabled={busy} onClick={shareImage}><ImageIcon className="mr-1.5 h-3.5 w-3.5" />{busy ? "Creo…" : "Immagine"}</Button>
      <Button size="sm" variant="outline" onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(text())}`, "_blank")}><MessageCircle className="mr-1.5 h-3.5 w-3.5" />WhatsApp</Button>
      <Button size="sm" variant="outline" onClick={() => { window.location.href = `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(getText())}`; }}><Mail className="mr-1.5 h-3.5 w-3.5" />Email</Button>
      <Button size="sm" variant="outline" onClick={async () => { await navigator.clipboard.writeText(text()); toast.success("Testo copiato"); }}><Copy className="mr-1.5 h-3.5 w-3.5" />Copia testo</Button>
      {onPrint && <Button size="sm" variant="outline" onClick={onPrint}><Printer className="mr-1.5 h-3.5 w-3.5" />Stampa</Button>}
    </div>
  );
}
