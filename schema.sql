-- One counter per opaque account, shared by all instances. No image or diary data.
CREATE TABLE IF NOT EXISTS meal_scan_usage (
 account text PRIMARY KEY, scan_day date NOT NULL, attempts integer NOT NULL CHECK (attempts > 0)
);

CREATE TABLE IF NOT EXISTS login_sessions (
 token bytea PRIMARY KEY, owner text NOT NULL, expires timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS login_expiry ON login_sessions(expires);
ALTER TABLE login_sessions ADD COLUMN IF NOT EXISTS display_name text;

-- Oura is optional. Account is the pilot's opaque account key. Credentials
-- are sealed with a separate server key and never appear in journal exports.
CREATE TABLE IF NOT EXISTS oura_connections (
 account text PRIMARY KEY, credentials bytea NOT NULL,
 attempted timestamptz, synced timestamptz, problem text NOT NULL DEFAULT ''
);
-- Existing connections keep their original sleep-only consent.
ALTER TABLE oura_connections ADD COLUMN IF NOT EXISTS expanded boolean NOT NULL DEFAULT false;
ALTER TABLE oura_connections ADD COLUMN IF NOT EXISTS scopes text[] NOT NULL DEFAULT ARRAY['daily'];
ALTER TABLE oura_connections ADD COLUMN IF NOT EXISTS coverage jsonb NOT NULL DEFAULT '{}';
-- A disconnected history has no OAuth material. Only sealed day records go
-- into backups. Their keys and erasure state are independent of PostgreSQL.
ALTER TABLE oura_connections ALTER COLUMN credentials DROP NOT NULL;
ALTER TABLE oura_connections ADD COLUMN IF NOT EXISTS recovery_id text;
ALTER TABLE oura_connections ADD COLUMN IF NOT EXISTS erasing boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS oura_recovery_id ON oura_connections(recovery_id);
CREATE TABLE IF NOT EXISTS oura_archive (
 key_id text NOT NULL, slot bytea NOT NULL, sealed bytea NOT NULL,
 PRIMARY KEY (key_id,slot)
);
CREATE TABLE IF NOT EXISTS oura_metrics (
 account text NOT NULL REFERENCES oura_connections(account) ON DELETE CASCADE,
 day text NOT NULL, scope text NOT NULL, collection text NOT NULL,
 samples jsonb NOT NULL CHECK (jsonb_typeof(samples)='array'),
 PRIMARY KEY (account,day,collection)
);
CREATE TABLE IF NOT EXISTS oura_sleep (
 account text NOT NULL REFERENCES oura_connections(account) ON DELETE CASCADE,
 day text NOT NULL, source text NOT NULL DEFAULT 'oura' CHECK (source='oura'),
 periods jsonb NOT NULL, score smallint,
 PRIMARY KEY (account,day)
);
CREATE TABLE IF NOT EXISTS entries (
 owner text NOT NULL, kind text NOT NULL, id text NOT NULL, day text NOT NULL,
 version bigint NOT NULL, updated timestamptz NOT NULL default now(),
 body jsonb, summary jsonb NOT NULL, PRIMARY KEY(owner,kind,id)
);
CREATE INDEX IF NOT EXISTS entry_date ON entries(owner,kind,day DESC,id DESC) WHERE body IS NOT NULL;
CREATE TABLE IF NOT EXISTS changes (
 owner text NOT NULL, kind text NOT NULL, id text NOT NULL, version bigint NOT NULL,
 saved timestamptz NOT NULL default now(), undo jsonb NOT NULL, checkpoint jsonb,
 PRIMARY KEY(owner,kind,id,version), FOREIGN KEY(owner,kind,id) REFERENCES entries
);
CREATE INDEX IF NOT EXISTS change_time ON changes(owner,saved desc);
-- Bound per-user logical data without scanning every record on every save.
CREATE TABLE IF NOT EXISTS journal_usage (
 owner text PRIMARY KEY, live_bytes bigint NOT NULL DEFAULT 0, history_bytes bigint NOT NULL DEFAULT 0,
 unit_change timestamptz
);
INSERT INTO journal_usage(owner,live_bytes,history_bytes)
 SELECT owner,sum(octet_length(coalesce(body::text,''))+128),
 (SELECT coalesce(sum(octet_length(c.undo::text)+octet_length(coalesce(c.checkpoint::text,''))+128),0)
  FROM changes c WHERE c.owner=e.owner) FROM entries e GROUP BY owner
 ON CONFLICT DO NOTHING;
CREATE OR REPLACE FUNCTION measure_entry() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE diff bigint; v bigint; boundary timestamptz;
BEGIN
 IF TG_TABLE_NAME='entries' THEN
  diff=octet_length(coalesce(NEW.body::text,''))+128;
  IF TG_OP='UPDATE' THEN
   diff=diff-octet_length(coalesce(OLD.body::text,''))-128;
   IF NEW.kind='profile' AND (OLD.body->>'unit') IS DISTINCT FROM (NEW.body->>'unit') THEN boundary=now(); END IF;
  END IF;
  INSERT INTO journal_usage(owner,live_bytes,unit_change) VALUES(NEW.owner,diff,boundary)
   ON CONFLICT(owner) DO UPDATE SET live_bytes=journal_usage.live_bytes+diff,
   unit_change=coalesce(boundary,journal_usage.unit_change) RETURNING live_bytes INTO v;
  IF v>12582912 AND diff>0 THEN RAISE EXCEPTION 'journal quota' USING ERRCODE='P1001'; END IF;
 ELSIF TG_OP='INSERT' THEN
  UPDATE journal_usage SET history_bytes=history_bytes+128+octet_length(NEW.undo::text)+octet_length(coalesce(NEW.checkpoint::text,''))
  WHERE owner=NEW.owner;
 ELSE
  UPDATE journal_usage SET history_bytes=history_bytes-128-octet_length(OLD.undo::text)-octet_length(coalesce(OLD.checkpoint::text,''))
  WHERE owner=OLD.owner;
 END IF;
 RETURN NULL;
END $$;
CREATE OR REPLACE TRIGGER account_size AFTER INSERT OR UPDATE ON entries FOR EACH ROW EXECUTE FUNCTION measure_entry();
CREATE OR REPLACE TRIGGER history_size AFTER INSERT OR DELETE ON changes FOR EACH ROW EXECUTE FUNCTION measure_entry();
