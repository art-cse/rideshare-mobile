BEGIN;
SET LOCAL lock_timeout = '5s';

ALTER TABLE public.kerkesat ADD COLUMN IF NOT EXISTS vendtakimi TEXT
  CHECK (vendtakimi IS NULL OR char_length(btrim(vendtakimi)) BETWEEN 1 AND 200);

CREATE OR REPLACE FUNCTION public.rideshare_create_request_details(
  actor TEXT, trip_id TEXT, seat_count INTEGER, meeting_point TEXT,
  lat DOUBLE PRECISION, lng DOUBLE PRECISION
) RETURNS TEXT LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog, public AS $$
DECLARE result TEXT;
BEGIN
  IF meeting_point IS NOT NULL AND char_length(btrim(meeting_point)) NOT BETWEEN 1 AND 200
    THEN RETURN 'vendtakimi'; END IF;
  IF (lat IS NOT NULL OR lng IS NOT NULL) AND
    (lat IS NULL OR lng IS NULL OR NOT (lat BETWEEN -90 AND 90 AND lng BETWEEN -180 AND 180))
    THEN RETURN 'vendndodhja'; END IF;

  -- The existing booking function checks identity, ownership, duplicates and seats.
  -- Its locks are released only after this statement commits.
  result := public.rideshare_request_action(actor, 'create', trip_id, NULL, seat_count);
  IF result = 'derguar' AND (meeting_point IS NOT NULL OR lat IS NOT NULL) THEN
    UPDATE public.kerkesat SET vendtakimi=btrim(meeting_point), latitude=lat, longitude=lng
      WHERE udhetari_id=actor AND udhetimi_id=trip_id AND statusi='pending';
  END IF;
  RETURN result;
END;
$$;
REVOKE ALL ON FUNCTION public.rideshare_create_request_details(TEXT,TEXT,INTEGER,TEXT,DOUBLE PRECISION,DOUBLE PRECISION) FROM PUBLIC;
COMMIT;
