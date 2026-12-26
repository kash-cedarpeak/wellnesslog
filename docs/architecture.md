# Architecture and footprint

The persistent app runs as three services. One Go process serves both the compiled interface and the API. PostgreSQL holds the records. Caddy handles public HTTPS. There is no separate Node.js service, cache cluster or job queue to administer.

```text
Browser ── HTTPS ── Caddy ── 127.0.0.1:8787 ── Go
                                               ├── embedded Svelte UI and first-party assets
                                               ├── Unix socket → PostgreSQL
                                               └── Google OpenID Connect
```

## Why these components?

| Component | Role | Operational trade-off |
| --- | --- | --- |
| Svelte 5 and Vite | Compile the browser app at build time | Rebuild the Go executable after changing the UI. The demo swaps in an in-memory adapter at build time. |
| Go and pgx | Serve static assets, authorize requests and run SQL through a bounded pool | Exercise pages open externally on request. UI and API can be rolled back together when the schema remains compatible. |
| PostgreSQL | Store versioned JSONB documents and summaries for reporting | The operator manages backups, schema changes and disk growth. |
| Caddy | Terminate HTTPS, renew certificates, compress responses and proxy to loopback | Public DNS and reachable ports 80 and 443 are required for the documented setup. |
| Google OpenID Connect | Verify account identity without storing user passwords | Google is required for login and provider discovery at server startup. A personal installation still needs an OAuth client. |

### What happens when I change one weight?

After 550 ms without another edit, the client sends a field path, new value and record version. The authenticated session determines the owner. PostgreSQL updates the affected document and its summary within a transaction. A stale version returns HTTP 409. The client can preserve pending edits for recovery.

A field patch saves network traffic. PostgreSQL still rewrites the affected JSONB row. Structural changes can send the full activity. The planner reads a week at a time and Log loads a single day. Export, restore and unit conversion can touch the entire account. Plan for their peak usage.

### How do recurring schedules work?

The profile stores the five windows, frequency and date boundaries. The [schedule helper](../src/schedule.js) expands only the requested range. An edited window gets its own versioned wellness record. Skipped windows use a dated marker so they stay hidden on reload. JSON exports include the schedule, saved entries and exceptions. No scheduler or nightly task is needed.

## Build size

The beta.6 preparation build produced a 12,673,184-byte Linux AMD64 executable with embedded assets. The gzip totals for JavaScript and CSS across all chunks were 94,304 and 19,265 bytes respectively. These measurements describe files. Measure process memory, database use and backup peaks on the intended host before sizing it. See [validation](../VALIDATION.md).

## Planning a small server

The target is a dedicated 1 GB Debian VPS. Build on a separate machine. The installer expects a clean host with at least 4 GB free space recommended by the [installation guide](self-hosting.md).

| Setting | Default | Meaning |
| --- | --- | --- |
| Go runtime | GOMAXPROCS 1, GOMEMLIMIT 150 MiB | Scheduler setting and soft memory target |
| systemd | MemoryHigh 210M, MemoryMax 300M | Service memory pressure threshold and ceiling |
| Database pool | 4 connections, 2 concurrent save requests | Bounds simultaneous work. More people can be signed in. |
| PostgreSQL | 96 MB shared buffers, 2 MB work memory | Multiple operations may each consume work memory |
| Account quota | 12 MiB by default | Logical live entries only. Revisions, indexes and database overhead need additional disk. |

No concurrent-user capacity has been established. Before publishing a minimum specification, replay realistic edits, reads, exports and backups on the target machine. Publish the dataset, concurrency, run length, p95 latency, errors, memory peaks, swap and disk growth.

## Where to read the implementation

- [Request handling and sign-in](../main.go) · [journal writes](../journal.go) · [schema](../schema.sql)
- [Server client](../src/) · [demo data](../src/demo.js)
- [Caddy](../deploy/Caddyfile) · [service limits](../deploy/wellnesslog.service) · [database settings](../deploy/postgres.conf)
