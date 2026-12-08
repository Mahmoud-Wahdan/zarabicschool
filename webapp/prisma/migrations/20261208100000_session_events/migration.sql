-- Batch 5 B5-01 (owner Q4, 2026-12-08): append-only session history.
-- Additive only: one new table, its indexes, foreign keys and triggers. No existing row is touched.

CREATE TABLE "session_events" (
    "id" UUID NOT NULL,
    "academy_id" UUID NOT NULL,
    "session_id" UUID NOT NULL,
    "event_type" VARCHAR(40) NOT NULL,
    "origin" VARCHAR(8) NOT NULL,
    "actor_user_id" UUID,
    "actor_role" VARCHAR(16),
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "refs" JSONB,
    "financial" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "session_events_pkey" PRIMARY KEY ("id"),
    -- A USER event names its actor; a SYSTEM event (worker, settlement) has none.
    CONSTRAINT "session_events_origin_check" CHECK (
        ("origin" = 'USER' AND "actor_user_id" IS NOT NULL)
        OR ("origin" = 'SYSTEM' AND "actor_user_id" IS NULL)
    )
);

CREATE INDEX "session_events_session_id_created_at_idx" ON "session_events"("session_id", "created_at");

CREATE INDEX "session_events_academy_id_created_at_idx" ON "session_events"("academy_id", "created_at");

ALTER TABLE "session_events" ADD CONSTRAINT "session_events_academy_id_fkey" FOREIGN KEY ("academy_id") REFERENCES "academies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "session_events" ADD CONSTRAINT "session_events_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "session_events" ADD CONSTRAINT "session_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- History is append-only: a correction is a new event, never an edit (owner Q4).
CREATE FUNCTION session_events_prevent_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Append-only history rows cannot be changed';
END;
$$;

CREATE TRIGGER session_events_append_only
BEFORE UPDATE OR DELETE ON "session_events"
FOR EACH ROW EXECUTE FUNCTION session_events_prevent_mutation();

CREATE TRIGGER session_events_no_truncate
BEFORE TRUNCATE ON "session_events"
FOR EACH STATEMENT EXECUTE FUNCTION session_events_prevent_mutation();

-- An event's academy must be its session's academy, so a history read scoped by academy can never
-- surface another academy's session. A USER event's actor must belong to that same academy and the
-- recorded role must be the actor's actual role, so a valid session id alone never lets a user of another
-- academy, or a mislabelled role, write into this history. Whether the actor may perform the operation is
-- decided by the server route before the change; this is the last line of defence for the tenant and the
-- identity. A SYSTEM event carries no actor and no role.
CREATE FUNCTION session_events_same_academy()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM "sessions" WHERE "id" = NEW."session_id" AND "academy_id" = NEW."academy_id") THEN
    RAISE EXCEPTION 'Session event academy does not match the session academy' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."origin" = 'USER' AND NOT EXISTS (
    SELECT 1 FROM "users"
     WHERE "id" = NEW."actor_user_id"
       AND "academy_id" = NEW."academy_id"
       AND "role"::text = NEW."actor_role"
  ) THEN
    RAISE EXCEPTION 'Session event actor is not a member of the session academy with the recorded role' USING ERRCODE = 'check_violation';
  END IF;
  IF NEW."origin" = 'SYSTEM' AND NEW."actor_role" IS NOT NULL THEN
    RAISE EXCEPTION 'A system session event has no actor role' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER session_events_same_academy
BEFORE INSERT ON "session_events"
FOR EACH ROW EXECUTE FUNCTION session_events_same_academy();
