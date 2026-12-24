-- ONLY for made-up data on your own computer. It lets the dashboard open without a login, as "Owner".
-- Never load this on a real server. To undo it: DROP FUNCTION khti.local_session(bytea);
\set ON_ERROR_STOP on
SET ROLE khti_owner;
CREATE OR REPLACE FUNCTION khti.local_session(p_session bytea) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, pg_temp AS $$
  INSERT INTO khti.session (token_hash, reviewer_id)
    SELECT p_session, id FROM khti.reviewer WHERE name = 'Owner' AND active
    ON CONFLICT (token_hash) DO UPDATE SET started_at = now(), last_seen = now()
$$;
GRANT EXECUTE ON FUNCTION khti.local_session TO khti_reviewer;
RESET ROLE;
