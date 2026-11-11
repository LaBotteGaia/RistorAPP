ALTER TYPE public.contract_kind ADD VALUE 'tirocinante';
ALTER TYPE public.contract_kind ADD VALUE 'stagista';
ALTER TABLE public.employees ALTER COLUMN contract_profile_id DROP NOT NULL;
COMMENT ON COLUMN public.employees.contract_profile_id IS 'Profilo di regole orarie; NULL = nessuna regola oraria standard (es. tirocinante, stagista).';