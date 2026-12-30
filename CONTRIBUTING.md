# Contributing to WellnessLog

A useful contribution can be as small as clarifying the first install, correcting a research link or making a button easier to operate with a keyboard.

## Contribution terms

Individuals and eligible organizations may contribute under the [WellnessLog Community License 1.0](LICENSE). Submit only work you have the right to share. Identify any third-party sources and their terms.

By submitting a contribution, you retain ownership and grant the WellnessLog maintainers a worldwide, royalty-free, nonexclusive right to review, reproduce, modify and distribute your contribution as part of Community under that license. This contribution permission covers Community alone. Using a contribution in a hosted service requires independent rights.

## Start locally

Use Node.js 24 and npm in the repository root.

```sh
npm ci
npm run demo
```

The demo uses the same Svelte components as the server. It resets on reload. Use invented records and keep personal exports, OAuth secrets and database files out of commits and screenshots.

Git records author and committer addresses in history. To keep your address private, [enable email privacy on GitHub](https://github.com/settings/emails) for web edits and merges. Set this checkout’s `git config --local user.email` to your GitHub no-reply address before committing or creating tags.

## Where to work

| Change | Start here |
| --- | --- |
| Home, navigation or daily feed | [App.svelte](src/App.svelte) and [design guidelines](DESIGN.md) |
| Recurring supplements | [Schedule rules](src/schedule.js) and [daily editor](src/Daily.svelte) |
| Journal entry and autosave | [Wellness editor](src/WellEditor.svelte) |
| Data access and backups | [API client](src/api.js), [Go journal](journal.go) and [schema](schema.sql) |
| Deployment | [Self-hosting guide](docs/self-hosting.md) and [architecture](docs/architecture.md) |

## Reviewing changes to main

Use a focused branch and open a pull request against `main` for every change, including documentation and release preparation. Review the exact revision and wait for **Merge gate** in **Validate**. It includes the security scan and fails on any skipped, failed or cancelled prerequisite. A local merge or a successful branch build does not record a pull request.

Maintainers should check the diff, test evidence and compatibility notes before merging through GitHub. If a check fails, correct the branch and rerun the affected checks. Publish releases from the reviewed commit on `main`. Keep sensitive vulnerability reports in the [private reporting process](SECURITY.md#how-to-report-a-problem) until disclosure is coordinated.

### Release and workflow review

[CODEOWNERS](.github/CODEOWNERS) routes workflow, signing, build and deployment changes to @kash-cedarpeak. It does not enforce branch rules or provide independent review of the owner's own changes.

- Review workflow permissions, action pins, checkout refs and every script that runs with credentials. Keep fork checks read-only on disposable runners. Never run contributor code with a privileged token or a production secret.
- Before opening the repository, review fork approvals and the package's Actions access. The registry grants access to the repository. Only the manual promotion job should request package writes. Review new workflows and older dispatchable refs as well.
- Keep signing keys outside GitHub Actions. Verify any public-key change through an independent channel and compare the expected release digest before promotion. A release does not grant permission to deploy.

## Before opening a pull request

1. Describe the user problem, steps to reproduce it and expected behavior. For sensitive findings follow [Security](SECURITY.md).
2. Work on a focused branch. Preserve existing data and JSON compatibility. Include a migration and recovery plan if a change affects stored records.
3. Run `node --test src/api.test.js`, `npm run test:components`, `npm run build` and `npm run build:demo`. For server or persistence changes, run the [database checks](VALIDATION.md) against disposable PostgreSQL. Check for skipped tests.
4. Include the results, known limitations and synthetic before-and-after screenshots for visible changes. Test narrow screens, keyboard navigation and failed saves.
5. Link to exercise publisher pages over HTTPS. Keep clips, copied thumbnails, arbitrary embeds and media CDN links out of the exercise catalog. Derive thumbnail URLs only from validated YouTube IDs. Only mount approved YouTube or Vimeo players after an explicit Play action. Document redistribution rights for other assets. Include publication links and limitations for research updates. Only submit contributions you have the right to share under the [MIT license](LICENSE).
