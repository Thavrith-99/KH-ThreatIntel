-- Passkey login. Every check is made here, so the API cannot act for somebody who is not logged in.
\set ON_ERROR_STOP on
SET ROLE khti_owner;

CREATE TABLE khti.passkey (
  credential_id bytea PRIMARY KEY CHECK (length(credential_id) BETWEEN 1 AND 1023),
  reviewer_id integer NOT NULL REFERENCES khti.reviewer (id),
  public_key bytea NOT NULL,
  sign_count bigint NOT NULL,
  added_day date NOT NULL DEFAULT khti.today()
);
-- Only hashes of codes and sessions are stored, so a copy of the database cannot be used to log in.
CREATE TABLE khti.setup_code (
  reviewer_id integer PRIMARY KEY REFERENCES khti.reviewer (id),
  code_hash bytea NOT NULL UNIQUE CHECK (length(code_hash) = 32),
  expires_at timestamptz NOT NULL
);
CREATE TABLE khti.session (
  token_hash bytea PRIMARY KEY CHECK (length(token_hash) = 32),
  reviewer_id integer NOT NULL REFERENCES khti.reviewer (id),
  started_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE khti.account_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  reviewer_id integer NOT NULL REFERENCES khti.reviewer (id),
  by_id integer REFERENCES khti.reviewer (id), -- NULL: done on the server itself
  event text NOT NULL CHECK (event IN
    ('login', 'logout', 'passkey_added', 'code_made', 'added', 'reset', 'turned_off', 'turned_on'))
);
CREATE FUNCTION khti.keep_account_log() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'the account log cannot be changed or deleted';
END $$;
CREATE TRIGGER keep_account_log BEFORE UPDATE OR DELETE OR TRUNCATE ON khti.account_log
  FOR EACH STATEMENT EXECUTE FUNCTION khti.keep_account_log();

-- Who is logged in? A session ends after 30 minutes without use, and after 12 hours in any case.
CREATE FUNCTION khti.me(p_session bytea) RETURNS TABLE (id integer, name text, role text)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  UPDATE khti.session s SET last_seen = now() FROM khti.reviewer r
  WHERE s.token_hash = p_session AND r.id = s.reviewer_id AND r.active
    AND s.last_seen > now() - interval '30 minutes' AND s.started_at > now() - interval '12 hours'
  RETURNING r.id, r.name, r.role
$$;

CREATE FUNCTION khti.need_owner(p_session bytea) RETURNS integer
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_id integer;
BEGIN
  SELECT m.id INTO v_id FROM khti.me(p_session) m WHERE m.role = 'owner';
  IF v_id IS NULL THEN RAISE insufficient_privilege USING MESSAGE = 'owner login needed'; END IF;
  RETURN v_id;
END $$;

CREATE FUNCTION khti.start_session(p_reviewer integer, p_session bytea) RETURNS void
LANGUAGE sql SET search_path = pg_catalog, pg_temp AS $$
  DELETE FROM khti.session WHERE last_seen < now() - interval '30 minutes'
    OR started_at < now() - interval '12 hours';
  INSERT INTO khti.session (token_hash, reviewer_id) VALUES (p_session, p_reviewer);
$$;

CREATE FUNCTION khti.code_owner(p_code bytea) RETURNS TABLE (id integer, name text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT r.id, r.name FROM khti.setup_code c JOIN khti.reviewer r ON r.id = c.reviewer_id
  WHERE c.code_hash = p_code AND c.expires_at > now() AND r.active
$$;

-- Uses the code, saves the passkey and logs in, all together. False: the code is not valid any more.
CREATE FUNCTION khti.add_passkey(
  p_code bytea, p_credential bytea, p_key bytea, p_count bigint, p_session bytea
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_id integer;
BEGIN
  DELETE FROM khti.setup_code c USING khti.reviewer r
    WHERE c.code_hash = p_code AND c.expires_at > now() AND r.id = c.reviewer_id AND r.active
    RETURNING r.id INTO v_id;
  IF v_id IS NULL THEN RETURN false; END IF;
  INSERT INTO khti.passkey (credential_id, reviewer_id, public_key, sign_count)
    VALUES (p_credential, v_id, p_key, p_count);
  PERFORM khti.start_session(v_id, p_session);
  INSERT INTO khti.account_log (reviewer_id, by_id, event) VALUES (v_id, v_id, 'passkey_added');
  RETURN true;
END $$;

CREATE FUNCTION khti.find_passkey(p_credential bytea)
RETURNS TABLE (public_key bytea, sign_count bigint)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  SELECT p.public_key, p.sign_count FROM khti.passkey p JOIN khti.reviewer r ON r.id = p.reviewer_id
  WHERE p.credential_id = p_credential AND r.active
$$;

CREATE FUNCTION khti.login(p_credential bytea, p_count bigint, p_session bytea) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_id integer;
BEGIN
  UPDATE khti.passkey p SET sign_count = p_count FROM khti.reviewer r
    WHERE p.credential_id = p_credential AND r.id = p.reviewer_id AND r.active
      AND (p.sign_count < p_count OR (p.sign_count = 0 AND p_count = 0))
    RETURNING r.id INTO v_id;
  IF v_id IS NULL THEN RETURN false; END IF;
  PERFORM khti.start_session(v_id, p_session);
  INSERT INTO khti.account_log (reviewer_id, by_id, event) VALUES (v_id, v_id, 'login');
  RETURN true;
END $$;

CREATE FUNCTION khti.logout(p_session bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  WITH ended AS (DELETE FROM khti.session WHERE token_hash = p_session RETURNING reviewer_id)
  INSERT INTO khti.account_log (reviewer_id, by_id, event)
    SELECT reviewer_id, reviewer_id, 'logout' FROM ended
$$;

CREATE FUNCTION khti.team(p_session bytea)
RETURNS TABLE (id integer, name text, role text, active boolean, passkeys bigint)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
BEGIN
  PERFORM khti.need_owner(p_session);
  RETURN QUERY SELECT r.id, r.name, r.role, r.active,
    (SELECT count(*) FROM khti.passkey p WHERE p.reviewer_id = r.id)
    FROM khti.reviewer r ORDER BY r.id;
END $$;

CREATE FUNCTION khti.add_reviewer(p_session bytea, p_name text, p_role text, p_code bytea)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_by integer := khti.need_owner(p_session); v_id integer;
BEGIN
  INSERT INTO khti.reviewer (name, role) VALUES (p_name, p_role) RETURNING reviewer.id INTO v_id;
  INSERT INTO khti.setup_code VALUES (v_id, p_code, now() + interval '24 hours');
  INSERT INTO khti.account_log (reviewer_id, by_id, event) VALUES (v_id, v_by, 'added');
  RETURN v_id;
END $$;

-- For a lost phone: removes the passkeys and sessions of one person and gives a new code.
CREATE FUNCTION khti.reset_reviewer(p_session bytea, p_reviewer integer, p_code bytea)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_by integer := khti.need_owner(p_session);
BEGIN
  PERFORM 1 FROM khti.reviewer WHERE id = p_reviewer AND id <> v_by AND active FOR UPDATE;
  IF NOT FOUND THEN RETURN false; END IF;
  DELETE FROM khti.session WHERE reviewer_id = p_reviewer;
  DELETE FROM khti.passkey WHERE reviewer_id = p_reviewer;
  DELETE FROM khti.setup_code WHERE reviewer_id = p_reviewer;
  INSERT INTO khti.setup_code VALUES (p_reviewer, p_code, now() + interval '24 hours');
  INSERT INTO khti.account_log (reviewer_id, by_id, event) VALUES (p_reviewer, v_by, 'reset');
  RETURN true;
END $$;

-- Owners cannot turn themselves off, so one active owner always remains.
CREATE FUNCTION khti.set_active(p_session bytea, p_reviewer integer, p_active boolean)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_by integer;
BEGIN
  PERFORM pg_advisory_xact_lock(7202); -- two owners cannot turn each other off together
  v_by := khti.need_owner(p_session);
  UPDATE khti.reviewer SET active = p_active WHERE id = p_reviewer AND id <> v_by;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT p_active THEN
    DELETE FROM khti.session WHERE reviewer_id = p_reviewer;
    DELETE FROM khti.setup_code WHERE reviewer_id = p_reviewer;
  END IF;
  INSERT INTO khti.account_log (reviewer_id, by_id, event)
    VALUES (p_reviewer, v_by, CASE WHEN p_active THEN 'turned_on' ELSE 'turned_off' END);
  RETURN true;
END $$;

-- Only for somebody with access to the server itself: the first login, or when the owner lost a passkey.
CREATE FUNCTION khti.owner_code(p_name text DEFAULT 'Owner') RETURNS text
LANGUAGE plpgsql SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_id integer; v_code text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
BEGIN
  SELECT id INTO STRICT v_id FROM khti.reviewer WHERE name = p_name AND role = 'owner' AND active;
  DELETE FROM khti.setup_code WHERE reviewer_id = v_id;
  INSERT INTO khti.setup_code VALUES (v_id, sha256(convert_to(v_code, 'UTF8')), now() + interval '15 minutes');
  INSERT INTO khti.account_log (reviewer_id, event) VALUES (v_id, 'code_made');
  RETURN v_code;
END $$;

-- A decision now needs a session. The database finds out who it is, not the API.
DROP FUNCTION khti.decide(bigint, integer, text, text, text);
CREATE FUNCTION khti.decide(
  p_session bytea, p_item bigint, p_action text, p_reason text, p_confidence text
) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
DECLARE v_id integer;
BEGIN
  SELECT m.id INTO v_id FROM khti.me(p_session) m;
  IF v_id IS NULL THEN RAISE insufficient_privilege USING MESSAGE = 'login needed'; END IF;
  UPDATE khti.item SET status = p_action WHERE id = p_item;
  IF NOT FOUND THEN RETURN false; END IF;
  INSERT INTO khti.decision (item_id, reviewer_id, action, reason, confidence)
    VALUES (p_item, v_id, p_action, p_reason, p_confidence);
  RETURN true;
END $$;

GRANT EXECUTE ON FUNCTION khti.me, khti.code_owner, khti.add_passkey, khti.find_passkey, khti.login,
  khti.logout, khti.team, khti.add_reviewer, khti.reset_reviewer, khti.set_active, khti.decide
  TO khti_reviewer;
GRANT SELECT ON khti.account_log TO khti_reviewer;
RESET ROLE;
