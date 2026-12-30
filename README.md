# WellnessLog Community Edition

**Your workouts, routines, and reflections in one self-hosted wellness journal.**

Community is source-available for free personal and public-benefit use. Individuals can self-host a private copy. Eligible nonprofits, government agencies and public or nonprofit schools, universities, research institutes and healthcare providers can run private instances for eligible programs. No registration or approval is required. Commercial use and redistribution are prohibited. See [examples and conditions](docs/licensing.md).

[wellnesslog.fit](https://wellnesslog.fit) · [Contributing](CONTRIBUTING.md) · [Community license](LICENSE) · [Security](SECURITY.md) · [Advisory status](SECURITY.md#published-dependency-advisories)

[Explore the features](https://wellnesslog.fit/) · [Try the demo](#try-the-demo) · [Self-host](#self-host) · [Architecture and footprint](docs/architecture.md)

[![WellnessLog Home showing a week of plans and eight cards for Strength, Cardio, Mobility, Recovery, Meditation, Sleep, Supplements and Journal](docs/media/home.png)](docs/media/home.png)

These screenshots use sample records. The same eight-card interface runs on your own server with Google sign-in and PostgreSQL. Each new account starts with reusable templates and an empty log.

## A day in WellnessLog

**Plan once, reuse often.** Pick a day in the week strip, start from a template, or copy selected activities from another day. Schedule a class by duration, or build a strength session with individual sets, reps, and weights.

| Start with a routine | Record a session |
| --- | --- |
| [![Templates for home workouts, classes, and daily supplements](docs/media/templates.png)](docs/media/templates.png) | [![Upper Body session with a completed set and weight logged](docs/media/activity.png)](docs/media/activity.png) |
| Preview a template before scheduling it. | Open a planned exercise, check off sets, and add notes. |

**Find what fits your routine.** Open the nine-dot menu to browse both libraries. Select several pieces of equipment together to see what you can do at home. For supplements, use one repeating schedule with five daily time slots.

| Exercise library | Supplement library |
| --- | --- |
| [![Dumbbell, adjustable clubbell, and kettlebell filters selected together](docs/media/equipment.png)](docs/media/equipment.png) | [![Supplement cards with color-coded function filters](docs/media/supplements.png)](docs/media/supplements.png) |
| Filter by equipment and muscle group, then open a movement for a written cue or a link to the original guide. Tap a YouTube thumbnail or Play to watch a supported guide. | Follow a function tag to related supplements. Open a card for potential benefits, cautions, and research links. |

**Capture a thought while it’s fresh.** Write as many entries as you like throughout the day. The journal adds the date and time automatically. Select a completed day to revisit your notes alongside your activities.

| Journal | Daily log |
| --- | --- |
| [![Journal editor with a timestamped autosave](docs/media/journal.png)](docs/media/journal.png) | [![Completed day with meditation, a journal entry, and tennis](docs/media/log.png)](docs/media/log.png) |

**See training over time.** Each bar splits completed sessions or active minutes into Strength, Cardio, Mobility and Recovery. Tap a label to isolate that activity, then tap it again to show all four. Open a week to compare days, or a day to see its log. Personal records show your heaviest completed lifts.

[![Progress with week navigation, a training chart, and personal records](docs/media/progress.png)](docs/media/progress.png)

## Community Edition

Log meals, supplements, workouts, sleep and your own reflections. Search foods, save [favorite dishes and recipes](docs/food-library.md), scan package labels locally and optionally look up barcodes. Home summarizes progress toward weekly goals, sleep and check-ins on your device. You can add your own reflections in Journal. [Meal photo estimates](docs/meal-photos.md) are optional. The operator supplies their own OpenAI API key and pays for scans. Review each meal before saving.

## Try the demo

With Node.js 24 and npm installed, run the following from the repository root.

```sh
npm ci
npm run demo
```

Open the local URL printed by Vite. Try **Strength → Upper Body**, check off a set, then open **Journal → Write entry**. The demo runs without a Google account or database. **Reloading resets all changes**, including entries marked auto-saved. Use sample data only.

## Self-host

See [releases and packages](docs/releases.md) for the versioned Linux AMD64 archive, checksums, [public container image](docs/releases.md#public-container) and production verification.

For a persistent personal log, the root project bundles a Svelte interface into a Go executable. PostgreSQL stores each account’s records. Caddy handles HTTPS and certificate renewal.

1. Prepare a fresh, dedicated Debian 12 or 13 AMD64 server, a domain, and a Google OAuth web client. Enter only the permitted Google addresses at the installer’s [sign-in prompt](docs/self-hosting.md#private-sign-in).
2. Follow the [build and installation guide](docs/self-hosting.md). The installer configures system services and expects a clean server.
3. Verify sign-in and configure [encrypted backups](docs/self-hosting.md#security-and-backups) before relying on the server for personal records.

Self-hosted installations need neither Resend nor Google Secret Manager. Use a local credentials file or the optional [OpenBao bundle](docs/openbao.md) with your own server or a loopback-only companion. Google OAuth still provides sign-in.

Use [daily insights](docs/local-insights.md) to compare sleep and daytime stress with your recent history, follow eight streaks and check in under Sleep and Journal. Comparisons run in the browser and need no AI key.

The optional [Oura integration](docs/oura.md) supports opt-in sync across eight permissions for one account. Manage access under **Apps → Oura Integration**. Without a sync key, only the one-time preview is available. Both are disabled by default.

Server backups include encrypted Oura history separately from the journal. [Configure independent recovery keys](docs/oura.md#recover-oura-history) to survive a host loss. Disconnecting can keep history. Permanent deletion retires its key across snapshots.

You can export a JSON backup and restore it to an empty account. CSV is available for analysis. Server administrators can access the database, so choose a host you trust.

## How small is the server?

The Go executable embeds the Svelte UI. Exercise guides link to their original publishers. Run it alongside PostgreSQL and Caddy. Node.js is only needed when building the interface. Google sign-in requires a separate OAuth client.

| Earlier beta.1 snapshot · Linux AMD64 | Result |
| --- | ---: |
| Application executable | 20.0 MiB |
| Browser JavaScript and CSS combined, gzip | 103.6 KiB |
| Go process after four anonymous requests | 16.9 MiB RSS |

These historical measurements predate the removal of bundled exercise videos. The memory figure excludes PostgreSQL, Caddy, the operating system and signed-in traffic. A 1 GB VPS is the design target. Whole-server capacity testing is still pending.

[Explore the stack](docs/architecture.md) · [Reproduce the measurements](VALIDATION.md) · [Explore the features](PRODUCT.md)

## Project notes

See [Continuous integration](docs/continuous-integration.md) for the checks that run on pull requests, how to reproduce them and how signed releases are verified.

- [Product overview](PRODUCT.md) · [Design notes](DESIGN.md) · [Validation](VALIDATION.md)
- WellnessLog is a tracking tool. Supplement topics describe areas of research and do not establish effectiveness or provide personal medical advice.
- Browsers request exercise thumbnails directly from YouTube before playback. YouTube receives the requested video IDs, IP address and browser information. Screenshots show the fallback icons to avoid copying these images.
- The self-hosted Community Edition uses the [WellnessLog Community License 1.0](LICENSE). See [licensing and notices](docs/licensing.md).
