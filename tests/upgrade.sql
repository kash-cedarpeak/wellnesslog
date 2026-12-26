-- A pre-beta session must survive upgrades and reruns. Disposable databases only.
CREATE TABLE login_sessions(token bytea PRIMARY KEY,owner text NOT NULL,expires timestamptz NOT NULL);
INSERT INTO login_sessions VALUES ('sample','synthetic',now()+interval '1 day');
\i schema.sql
\i schema.sql
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM login_sessions WHERE owner='synthetic' AND display_name IS NULL)
 THEN RAISE EXCEPTION 'pre-beta session lost'; END IF;
END $$;
