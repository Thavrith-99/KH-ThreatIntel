-- The database enforces the main rules, so a mistake in the API cannot break them:
--   khti_public   can only add a report. It cannot read anything.
--   khti_reviewer can read, and can add a decision. It cannot change or delete one.
\set ON_ERROR_STOP on
CREATE ROLE khti_owner NOLOGIN;
CREATE ROLE khti_public LOGIN CONNECTION LIMIT 20;
CREATE ROLE khti_reviewer LOGIN CONNECTION LIMIT 10;
ALTER ROLE khti_public SET statement_timeout = '5s';
ALTER ROLE khti_reviewer SET statement_timeout = '10s';
REVOKE ALL ON SCHEMA public FROM PUBLIC;
REVOKE ALL ON DATABASE khti FROM PUBLIC;
GRANT CONNECT ON DATABASE khti TO khti_public, khti_reviewer;

CREATE SCHEMA khti AUTHORIZATION khti_owner;
SET ROLE khti_owner;
ALTER DEFAULT PRIVILEGES REVOKE EXECUTE ON FUNCTIONS FROM PUBLIC;

-- The day in Cambodia. We never store the exact time of a report.
CREATE FUNCTION khti.today() RETURNS date LANGUAGE sql STABLE
  RETURN (now() AT TIME ZONE 'Asia/Phnom_Penh')::date;

CREATE TABLE khti.reviewer (
  id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  name text NOT NULL UNIQUE CHECK (length(name) BETWEEN 1 AND 80),
  role text NOT NULL CHECK (role IN ('reviewer', 'owner')),
  active boolean NOT NULL DEFAULT true
);
INSERT INTO khti.reviewer (name, role) VALUES ('Owner', 'owner');

-- One row for each different link, message, file name or Telegram name.
CREATE TABLE khti.item (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('link', 'message', 'file', 'telegram')),
  value text NOT NULL CHECK (length(value) BETWEEN 1 AND 2000),
  value_hash bytea NOT NULL UNIQUE CHECK (length(value_hash) = 32),
  language text NOT NULL CHECK (language IN ('km', 'en')),
  status text NOT NULL DEFAULT 'waiting'
    CHECK (status IN ('waiting', 'evidence', 'approved', 'rejected')),
  signs text[], -- NULL: the checker has not looked at it yet
  created_day date NOT NULL DEFAULT khti.today()
);
CREATE INDEX item_status ON khti.item (status);

-- One row for each time somebody sent it. There is no address, name or time here.
CREATE TABLE khti.report (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES khti.item (id) ON DELETE CASCADE,
  category text NOT NULL CHECK (category IN ('bank', 'job', 'money', 'account', 'file', 'other')),
  source_app text NOT NULL CHECK (source_app IN ('telegram', 'sms', 'facebook', 'email', 'other')),
  day date NOT NULL DEFAULT khti.today()
);
CREATE INDEX report_item ON khti.report (item_id);
CREATE INDEX report_day ON khti.report (day);

CREATE TABLE khti.decision (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  item_id bigint NOT NULL REFERENCES khti.item (id),
  reviewer_id integer NOT NULL REFERENCES khti.reviewer (id),
  action text NOT NULL CHECK (action IN ('waiting', 'evidence', 'approved', 'rejected')),
  reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 3 AND 2000),
  confidence text CHECK (confidence IN ('low', 'medium', 'high')),
  decided_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((action = 'approved') = (confidence IS NOT NULL))
);
CREATE INDEX decision_item ON khti.decision (item_id);

CREATE FUNCTION khti.keep_decisions() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'decisions cannot be changed or deleted';
END $$;
CREATE TRIGGER keep_decisions BEFORE UPDATE OR DELETE OR TRUNCATE ON khti.decision
  FOR EACH STATEMENT EXECUTE FUNCTION khti.keep_decisions();

-- Returns false when the daily limit is reached.
CREATE FUNCTION khti.add_report(
  p_kind text, p_value text, p_hash bytea, p_language text,
  p_category text, p_source_app text, p_daily_limit integer
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_item bigint;
BEGIN
  -- One at a time, so many requests together cannot pass the limit.
  PERFORM pg_advisory_xact_lock(7201);
  IF (SELECT count(*) FROM khti.report WHERE day = khti.today()) >= least(p_daily_limit, 5000) THEN
    RETURN false;
  END IF;
  INSERT INTO khti.item (kind, value, value_hash, language)
    VALUES (p_kind, p_value, p_hash, p_language) ON CONFLICT (value_hash) DO NOTHING;
  SELECT id INTO STRICT v_item FROM khti.item WHERE value_hash = p_hash;
  INSERT INTO khti.report (item_id, category, source_app) VALUES (v_item, p_category, p_source_app);
  RETURN true;
END $$;

-- Saves the decision and the new status together. Returns false when there is no such item.
CREATE FUNCTION khti.decide(
  p_item bigint, p_reviewer integer, p_action text, p_reason text, p_confidence text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM khti.reviewer WHERE id = p_reviewer AND active) THEN
    RAISE EXCEPTION 'reviewer is not active';
  END IF;
  UPDATE khti.item SET status = p_action WHERE id = p_item;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO khti.decision (item_id, reviewer_id, action, reason, confidence)
    VALUES (p_item, p_reviewer, p_action, p_reason, p_confidence);
  RETURN true;
END $$;

GRANT USAGE ON SCHEMA khti TO khti_public, khti_reviewer;
GRANT EXECUTE ON FUNCTION khti.add_report TO khti_public;
GRANT EXECUTE ON FUNCTION khti.decide, khti.today TO khti_reviewer;
GRANT SELECT ON khti.item, khti.report, khti.decision, khti.reviewer TO khti_reviewer;
RESET ROLE;
