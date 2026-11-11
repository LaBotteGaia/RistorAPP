ALTER TABLE public.roles ADD COLUMN IF NOT EXISTS sort_order int NOT NULL DEFAULT 100;
UPDATE public.roles SET sort_order = CASE code
  WHEN 'chef' THEN 10 WHEN 'aiuto_cuoco' THEN 20 WHEN 'lavapiatti' THEN 90
  WHEN 'resp_sala' THEN 10 WHEN 'cameriere' THEN 20 WHEN 'cassa' THEN 30
  WHEN 'pizzaiolo' THEN 10 WHEN 'aiuto_pizzaiolo' THEN 20
  WHEN 'barista' THEN 10 WHEN 'barista_colazioni' THEN 20 ELSE 100 END;