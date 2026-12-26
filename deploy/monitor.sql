-- Aggregates only. Does not print journal contents, emails, or user IDs.
SELECT pg_size_pretty(pg_database_size(current_database())) AS database_size;
SELECT count(*) AS accounts, pg_size_pretty(sum(live_bytes)::bigint) AS live_estimate,
 pg_size_pretty(sum(history_bytes)::bigint) AS history_estimate FROM journal_usage;
SELECT count(*) AS postgres_connections FROM pg_stat_activity WHERE datname=current_database();
SELECT kind,count(*) AS records FROM entries WHERE body IS NOT NULL GROUP BY kind;
