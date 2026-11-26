BEGIN;
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS public.njoftimet (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kerkesa_id BIGINT NOT NULL REFERENCES public.kerkesat(id) ON DELETE CASCADE,
  marresi_id TEXT NOT NULL REFERENCES public.profilet(github_id),
  lloji TEXT NOT NULL CHECK (lloji = 'accepted'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  read_at TIMESTAMPTZ,
  UNIQUE (kerkesa_id, lloji)
);
CREATE INDEX IF NOT EXISTS njoftimet_marresi_id ON public.njoftimet (marresi_id, id DESC);

-- Runs in the same transaction as the request and seat updates.
-- Any unexpected write failure rolls the entire acceptance back.
CREATE OR REPLACE FUNCTION public.rideshare_notify_acceptance()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
BEGIN
  INSERT INTO public.njoftimet (kerkesa_id, marresi_id, lloji)
  VALUES (NEW.id, NEW.udhetari_id, 'accepted')
  ON CONFLICT (kerkesa_id, lloji) DO NOTHING;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.rideshare_notify_acceptance() FROM PUBLIC;

DROP TRIGGER IF EXISTS rideshare_notify_acceptance ON public.kerkesat;
CREATE TRIGGER rideshare_notify_acceptance
AFTER UPDATE OF statusi ON public.kerkesat
FOR EACH ROW WHEN (OLD.statusi = 'pending' AND NEW.statusi = 'accepted')
EXECUTE FUNCTION public.rideshare_notify_acceptance();
COMMIT;
