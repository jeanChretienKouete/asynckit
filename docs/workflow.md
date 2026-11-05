# Workflow and helper reference

AsyncKit separates editable project facts (`.spec/`) from managed workflow/runtime files (`.asynckit/` and agent entrypoints). The local helper maintains state and evidence; the host agent reads the skills, makes engineering judgments, and performs authorized work. No model or deployment provider is embedded in the CLI.

## Exit checks

| Stage | Exit requirement |
| --- | --- |
| Specify | Intent, scope, acceptance criteria; no recorded blockers |
| Plan | Current specify record; substantive approach/test/release sections; declared test layers |
| Task | Current prior stages; actionable checkbox tasks |
| Implement | Current prior stages; implementation/local verification checklist complete |
| Verify | Current prior stages; each required layer's latest result passed for current source; acceptance IDs mapped in verification.md; expected red/green command pair or justified exception |
| Release | Current verification; deployment URL/approval reference/rollback plus fresh post-deploy smoke result, or explicit user deferral |
| Archive completed | Current release record and all prior requirements still valid |

`gate <stage>` checks without marking completion. `advance <stage>` records its input signature and invalidates later completion records. Gates check structural/evidence invariants, not product semantics. Red/green checks match a later passing command and layer to an explicitly expected failing command; they cannot prove every behavior used TDD. The skill requires that judgment for each slice.

The full command reference is available with `node .asynckit/bin/asynckit.mjs --help`. All commands support `--path <project>` and machine output with `--json`; lifecycle commands that operate on an existing change accept `--change <id>`. Without --path, the CLI searches upward for the nearest initialized project. Initialization uses the chosen directory exactly.

## Typical helper sequence

The agent writes the artifacts between these commands:

```sh
node .asynckit/bin/asynckit.mjs change new "CSV export" --id csv-export
# Fill spec.md and resolve blockers.
node .asynckit/bin/asynckit.mjs advance specify
# Fill plan.md, establish commands, select relevant layers.
node .asynckit/bin/asynckit.mjs tests require unit,integration
node .asynckit/bin/asynckit.mjs advance plan
# Fill tasks.md.
node .asynckit/bin/asynckit.mjs advance task
# Implement with expected-red and passing checks; finish tasks.
node .asynckit/bin/asynckit.mjs advance implement
# Run final required checks, write verification.md with AC evidence.
node .asynckit/bin/asynckit.mjs advance verify
# Follow actual release authorization. Example: explicit user deferral.
node .asynckit/bin/asynckit.mjs release defer --reason "User requested local delivery only."
node .asynckit/bin/asynckit.mjs advance release
node .asynckit/bin/asynckit.mjs archive --outcome completed
```

To record a real authorized release, use `release record --url ... --approval ... --rollback ...`, then `run smoke -- <command>` and `advance release`. Recording release metadata does not invoke deployment. The release skill uses the project's actual tools and records their results.

## Resume, blockers and evidence

`status`/`resume` computes the earliest unfinished or invalidated stage from artifacts, source, task state and evidence. It does not rewrite checkboxes. Changes to the spec, plan, task definitions or project guidance invalidate stages that depended on them. Checking existing tasks preserves the task-stage signature but changes the implementation-stage signature. Editing source invalidates verification. A failed latest command in a required layer supersedes an earlier pass.

`blockers add "question"` prevents advancement; `blockers clear` is used after resolution. Multiple changes are supported with `change list`, `change use <id>` and explicit --change. Do not select an unrelated active change just because it exists.

Command evidence includes argv, exit code, timestamps, source revision, source mutation/timeout flags, and a bounded log path. A command that edits source during execution is not accepted as passing evidence. The default timeout is 10 minutes, configurable with `--timeout <milliseconds>` up to one day. Interruptions kill the running process group on POSIX and record failure when possible. Forcible termination may leave a lock; remove it only after checking the process is no longer running. Windows cancellation terminates the direct child; tools spawning their own process trees may need separate cleanup.

State/config/manifest JSON have schemaVersion 1. These are local metadata, not an authorization/security boundary. Don't hand-edit success records. Recover corrupted files from version control and rerun checks rather than manufacturing evidence. Archives preserve the complete change folder and separate bounded logs; recorded log paths are updated to their archive location.

## Safe updates

AsyncKit hashes full managed files and only the owned block of shared instruction files. Init/update preflight every destination and conflict before writes. Updates preserve .spec entirely, retain custom config fields, and remove only unchanged obsolete adapter files. A transaction rolls back completed file writes after an ordinary I/O error; it is not guaranteed crash-atomic across an OS/power failure. Run doctor and restore affected files from version control after such an interruption.

No downgrade or automatic network upgrade occurs. `update --dry-run` reports proposed changes/conflicts without modifying state. A locally edited managed file blocks the entire update. Store desired custom behavior in project-owned guidance; preserve custom managed edits separately before restoring/updating the generated file.
