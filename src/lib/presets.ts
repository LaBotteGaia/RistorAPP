export type LocationKind = "pubblico_esercizio" | "bistrot" | "agriturismo" | "pizzeria";
export type WorkGroupCode = "sala" | "cucina" | "pizzeria" | "bar";

export const LOCATION_KINDS: { value: LocationKind; label: string }[] = [
  { value: "pubblico_esercizio", label: "Pubblico esercizio" },
  { value: "bistrot", label: "Bistrot" },
  { value: "agriturismo", label: "Agriturismo" },
  { value: "pizzeria", label: "Pizzeria" },
];

export const PRESET_WORK_GROUPS: Record<LocationKind, WorkGroupCode[]> = {
  pubblico_esercizio: ["sala", "cucina", "bar"],
  bistrot: ["sala", "cucina"],
  agriturismo: ["sala", "cucina"],
  pizzeria: ["sala", "cucina", "pizzeria"],
};

export const PRESET_AREAS: Record<WorkGroupCode, string[]> = {
  sala: ["Sala Principale", "Dehors"],
  cucina: ["Linea Calda", "Lavaggio"],
  pizzeria: ["Forno", "Banco Pizze"],
  bar: ["Banco Bar"],
};

export type WindowPreset = { code: string; label: string; open: string; close: string };
const W = {
  colazione: { code: "colazione", label: "Colazione", open: "07:00", close: "11:00" },
  pranzo: { code: "pranzo", label: "Pranzo", open: "12:00", close: "15:00" },
  aperitivo: { code: "aperitivo", label: "Aperitivo", open: "18:00", close: "20:00" },
  cena: { code: "cena", label: "Cena", open: "19:00", close: "23:30" },
};
export const PRESET_WINDOWS: Record<LocationKind, WindowPreset[]> = {
  pubblico_esercizio: [W.colazione, W.pranzo, W.aperitivo, W.cena],
  bistrot: [W.pranzo, { ...W.cena, close: "00:30" }],
  agriturismo: [{ ...W.pranzo, open: "12:30", close: "15:30" }, { ...W.cena, open: "19:30", close: "23:00" }],
  pizzeria: [W.pranzo, { ...W.cena, open: "18:30", close: "01:30" }],
};

export type RolePreset = { code: string; name: string; offset: number; start: number; critical?: boolean; heavy?: boolean };
export const PRESET_ROLES: Record<WorkGroupCode, RolePreset[]> = {
  cucina: [
    { code: "chef", name: "Chef", offset: -30, start: -120, critical: true },
    { code: "aiuto_cuoco", name: "Aiuto cuoco", offset: 0, start: -90 },
    { code: "lavapiatti", name: "Lavapiatti", offset: 45, start: -30, heavy: true },
  ],
  sala: [
    { code: "resp_sala", name: "Responsabile di sala", offset: 30, start: -60, critical: true },
    { code: "cameriere", name: "Cameriere", offset: 30, start: -30, heavy: true },
    { code: "cassa", name: "Cassa e sala", offset: 30, start: -15 },
  ],
  pizzeria: [
    { code: "pizzaiolo", name: "Pizzaiolo", offset: -15, start: -90, critical: true },
    { code: "aiuto_pizzaiolo", name: "Aiuto pizzaiolo", offset: 0, start: -60 },
  ],
  bar: [
    { code: "barista", name: "Barista", offset: 15, start: -30 },
    { code: "barista_colazioni", name: "Barista colazioni", offset: 0, start: -30 },
  ],
};

export const OFFSET_MIN = -60;
export const OFFSET_MAX = 60;
export const OFFSET_STEP = 15;
/** Ingresso rispetto all'apertura della fascia: negativo = prima dell'apertura. */
export const START_OFFSET_MIN = -180;
export const START_OFFSET_MAX = 60;

export const WEEKDAYS = ["Lunedì", "Martedì", "Mercoledì", "Giovedì", "Venerdì", "Sabato", "Domenica"] as const;

/** Un orario sotto la soglia di rollover appartiene al giorno operativo precedente. */
export function crossesMidnight(open: string, close: string): boolean {
  return close < open;
}

export function slugify(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export const WIZARD_STEPS = [
  { n: 1, title: "Gruppo e locali" },
  { n: 2, title: "Struttura operativa" },
  { n: 3, title: "Mansioni e deflusso" },
  { n: 4, title: "Contratto nazionale" },
  { n: 5, title: "Settimana tipo" },
  { n: 6, title: "Persone, ferie e verifica" },
] as const;

/** Profili orari tipici (CCNL Turismo, da verificare con il consulente). Minuti. */
export const PRESET_CONTRACTS = [
  { code: "tempo_pieno", name: "Tempo pieno 40h", max_daily_minutes: 600, max_weekly_minutes: 2880, min_rest_minutes: 660 },
  { code: "part_time_30", name: "Part-time 30h", max_daily_minutes: 480, max_weekly_minutes: 1800, min_rest_minutes: 660 },
  { code: "part_time_20", name: "Part-time 20h", max_daily_minutes: 360, max_weekly_minutes: 1200, min_rest_minutes: 660 },
  { code: "chiamata", name: "Lavoro a chiamata", max_daily_minutes: 600, max_weekly_minutes: null, min_rest_minutes: 660 },
];

export const CONTRACT_KINDS = [
  { value: "tempo_pieno", label: "Tempo pieno" },
  { value: "part_time", label: "Part-time" },
  { value: "chiamata", label: "A chiamata" },
  { value: "collaborazione_coordinata", label: "Collaborazione" },
  { value: "socio_lavoratore", label: "Socio lavoratore" },
  { value: "collaboratore_familiare", label: "Collaboratore familiare" },
  { value: "tirocinante", label: "Tirocinante" },
  { value: "stagista", label: "Stagista" },
] as const;

/** Anno ferie corrente dato il mese di inizio (1-12). */
export function vacationYear(startMonth: number, d = new Date()): number {
  return d.getMonth() + 1 >= startMonth ? d.getFullYear() : d.getFullYear() - 1;
}

export const CCNL_OPTIONS = [
  { value: "turismo", label: "CCNL Turismo" },
  { value: "pubblici_esercizi", label: "CCNL Pubblici Esercizi (FIPE)" },
  { value: "commercio", label: "CCNL Commercio e Terziario" },
  { value: "agricoltura", label: "CCNL Operai Agricoli (agriturismo)" },
  { value: "altro", label: "Altro" },
] as const;
