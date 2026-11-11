CREATE OR REPLACE FUNCTION public.effective_config_version(p_location uuid, p_service_date date)
 RETURNS uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO ''
AS $function$
  select coalesce(
    (select v.id from public.location_config_versions v
      where v.location_id = p_location and v.effective_from <= p_service_date
      order by v.effective_from desc limit 1),
    (select v.id from public.location_config_versions v
      where v.location_id = p_location order by v.effective_from asc limit 1))
$function$;