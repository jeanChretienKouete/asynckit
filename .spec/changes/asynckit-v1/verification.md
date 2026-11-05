# AsyncKit v1 verification

## Acceptance evidence

- AC1: Adapter/initialization integration tests cover empty and existing directories, all five selected layouts, instruction preservation, initial collisions, symlinks and repeat initialization. Interactive TTY setup successfully selected Codex and DSH using `1,5`.
- AC2: 40 generated SKILL.md bundles across five adapters passed the skill-creator validator. Stage instructions, shared contract and orchestrator are installed with working project-relative references.
- AC3: Unit and integration tests cover section/task gates, fresh required-layer evidence, intended-red/green or explicit exceptions, missing commands, failures, source mutation, timeouts and bounded logs. CLI E2E exercises the full state flow.
- AC4: Tests cover stale source, changed requirements/tasks, active-change selection, blockers, manual spec directories, preserved other changes and interrupted archive-pointer cleanup.
- AC5: Tests cover no-write dry runs, full conflict aborts, managed blocks, project-owned files, locked operations, tampered manifests, symlinks, ordinary I/O rollback, clean newer-version updates and downgrade rejection. A regression demonstrates that the standalone helper rejects local workflow edits instead of adopting them as trusted templates.
- AC6: E2E archive-growth test confirms reported context is unchanged after adding a large archive. Runner logs retain bounded head/tail output, while normal CLI output stays concise. Generated startup instruction/description content measured 1,283 characters; the empty-project context estimate was 1,706 tokens using characters/4, excluding source, conversation, tool output and host overhead.
- AC7: CLI E2E uses an actual local HTTP server. Release stays blocked with missing approval metadata or failed health checks, and completes only after a real passing smoke request. Other cases cover explicit deferral and cancelled outcomes without fabricated test passes.
- AC8: E2E packs the real npm distributable, installs it offline with scripts disabled, exercises the registered executable, initializes a project, removes the package installation and verifies the copied runtime still works. The final local distribution is dist/asynckit-1.0.0.tgz (29,007 bytes packed, 91,250 bytes unpacked).

## Commands and results

- `npm run test:coverage` on Node 24.21.0: 29 tests passed, 0 failed. Line coverage 97.98%; branch coverage 80.71%; function coverage 93.44%.
- `npm exec --yes --package=node@20 -- node --test test/*.test.mjs`: 29 tests passed, 0 failed. The final modified change-selection regression was rerun separately on Node 20 and passed.
- `python3 .../skill-creator/scripts/quick_validate.py <generated-skill-directory>`: all 40 generated skill bundles passed.
- Interactive `node bin/asynckit.mjs init <temporary-project>`: selected Codex and DSH; exited successfully.
- `npm pack --pack-destination dist --json`: produced asynckit@1.0.0 with 21 package entries and no bundled dependencies.

## Review

Known boundaries: live authenticated sessions in Codex, Claude Code, OpenCode, Cursor and DSH were not launched. Native files are checked against documented contracts and structural validators. Gates assess structural/evidence invariants; agent semantic judgments and actual human authorization cannot be proven by these records. External publishing/deployment was not requested or performed. CI is configured for Ubuntu with Node 20/22/24; local full suites exercised Node 20 and 24, not Windows or macOS.

No unresolved implementation failures remain in the exercised scenarios. Source and local package are ready for review/use. Actual registry publication remains an external release action requiring explicit authorization.
