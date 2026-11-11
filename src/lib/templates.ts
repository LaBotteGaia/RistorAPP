import { supabase } from "@/integrations/supabase/client";
import { latestVersionId, must } from "@/lib/db";

export type TemplatePayload = {
  windows: { code: string; label: string; sort: number; open: string | null; close: string | null }[];
  depts: {
    wg: string; name: string; areas: string[]; closures: number[];
    roles: { code: string; name: string; critical: boolean; heavy: boolean; start: number; end: number }[];
    slots: { wd: number; time: string; end?: string | null; win?: string | null; n: number; role: string | null }[];
  }[];
};

/** Legge la struttura completa di un locale (passi 2, 3 e 5) in forma riusabile. */
export async function snapshotLocation(locId: string): Promise<TemplatePayload> {
  const v = await latestVersionId(locId);
  const [depts, areas, wins, hours, roles, offs, closures, slots] = await Promise.all([
    must(supabase.from("departments").select("id,name,work_groups(code)").eq("location_id", locId)),
    must(supabase.from("operational_areas").select("department_id,name").eq("location_id", locId)),
    must(supabase.from("service_windows").select("id,code,label,sort_order").eq("location_id", locId)),
    must(supabase.from("service_window_hours").select("service_window_id,open_time,close_time").eq("config_version_id", v)),
    must(supabase.from("roles").select("id,department_id,code,name,is_critical,is_heavy").eq("location_id", locId).is("archived_at", null)),
    must(supabase.from("role_offsets").select("role_id,start_offset_min,end_offset_min").eq("config_version_id", v).is("area_id", null)),
    must(supabase.from("department_day_closures").select("department_id,weekday").eq("config_version_id", v)),
    must(supabase.from("department_day_slots").select("department_id,weekday,start_time,end_time,headcount,role_id,service_window_id").eq("config_version_id", v)),
  ]);
  const code = (id: string | null) => roles.find((r) => r.id === id)?.code ?? null;
  return {
    windows: wins.map((w) => { const h = hours.find((x) => x.service_window_id === w.id);
      return { code: w.code, label: w.label, sort: w.sort_order, open: h?.open_time ?? null, close: h?.close_time ?? null }; }),
    depts: (depts as unknown as { id: string; name: string; work_groups: { code: string } | null }[]).map((d) => ({
      wg: d.work_groups?.code ?? "", name: d.name,
      areas: areas.filter((a) => a.department_id === d.id).map((a) => a.name),
      closures: closures.filter((c) => c.department_id === d.id).map((c) => c.weekday),
      roles: roles.filter((r) => r.department_id === d.id).map((r) => { const o = offs.find((x) => x.role_id === r.id);
        return { code: r.code, name: r.name, critical: r.is_critical, heavy: r.is_heavy, start: o?.start_offset_min ?? 0, end: o?.end_offset_min ?? 0 }; }),
      slots: slots.filter((s) => s.department_id === d.id).map((s) => ({ wd: s.weekday, time: s.start_time, end: s.end_time, win: wins.find((w) => w.id === s.service_window_id)?.code ?? null, n: s.headcount, role: code(s.role_id) })),
    })),
  };
}

/** Applica un modello aggiungendo solo ciò che manca: reparti e fasce già presenti restano invariati. */
export async function applyTemplate(tenantId: string, locId: string, p: TemplatePayload) {
  const v = await latestVersionId(locId);
  const base = { tenant_id: tenantId, location_id: locId };
  const [wgs, depts, wins] = await Promise.all([
    must(supabase.from("work_groups").select("id,code").eq("tenant_id", tenantId)),
    must(supabase.from("departments").select("work_group_id").eq("location_id", locId)),
    must(supabase.from("service_windows").select("id,code").eq("location_id", locId)),
  ]);
  for (const w of p.windows) {
    if (wins.some((x) => x.code === w.code)) continue;
    const row = await must(supabase.from("service_windows").insert({ ...base, code: w.code, label: w.label, sort_order: w.sort }).select("id").single());
    wins.push({ id: row.id, code: w.code });
    if (w.open && w.close) await must(supabase.from("service_window_hours").insert({ ...base, config_version_id: v, service_window_id: row.id, open_time: w.open, close_time: w.close }));
  }
  for (const d of p.depts) {
    const wg = wgs.find((x) => x.code === d.wg);
    if (!wg || depts.some((x) => x.work_group_id === wg.id)) continue;
    const dept = await must(supabase.from("departments").insert({ ...base, work_group_id: wg.id, name: d.name }).select("id").single());
    if (d.areas.length) await must(supabase.from("operational_areas").insert(d.areas.map((name) => ({ ...base, department_id: dept.id, name }))));
    const ids: Record<string, string> = {};
    for (const r of d.roles) {
      const row = await must(supabase.from("roles").insert({ ...base, department_id: dept.id, code: r.code, name: r.name, is_critical: r.critical, is_heavy: r.heavy }).select("id").single());
      ids[r.code] = row.id;
      await must(supabase.from("role_offsets").insert({ ...base, config_version_id: v, role_id: row.id, start_offset_min: r.start, end_offset_min: r.end }));
    }
    const dv = { ...base, config_version_id: v, department_id: dept.id };
    if (d.closures.length) await must(supabase.from("department_day_closures").insert(d.closures.map((weekday) => ({ ...dv, weekday }))));
    if (d.slots.length) await must(supabase.from("department_day_slots").insert(d.slots.map((s) => ({ ...dv, weekday: s.wd, start_time: s.time, end_time: s.end ?? null, service_window_id: wins.find((w) => w.code === s.win)?.id ?? null, headcount: s.n, role_id: s.role ? ids[s.role] ?? null : null }))));
  }
}
