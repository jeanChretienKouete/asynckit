# AsyncKit

A compact Spec Driven Development kit for coding agents. Take an idea through specification, planning, tasks, TDD, verification, and an approved release. Keep the human involved for consequential uncertainty and external actions; let the agent handle routine decisions and artifacts.

AsyncKit is a local CLI plus portable Markdown skills. It makes no model calls, requires no API key, and has no runtime dependencies. The host coding agent does the AI work using your existing account.

## Start here

Requires Node.js 20.11 or newer. From this checkout:

```sh
node ./bin/asynckit.mjs init /path/to/your-project --agent codex
```

The project directory can be empty or contain an existing codebase. To install the CLI from this checkout:

```sh
npm install --global .
asynckit init
```

Interactive initialization asks which adapters to install. For scripts, select them explicitly:

```sh
asynckit init ./my-product --agents codex,claude,opencode,cursor,dsh
```

Only selected adapters are installed. Then open the target project in your agent. In Codex, invoke:

```text
$asynckit Build a small inventory app for a local shop, with stock adjustments and low-stock alerts.
```

In Claude Code, OpenCode, Cursor, or DeepSeek Harness, use `/asynckit` with the same request. Start a fresh agent session if newly installed skills are not discovered. Ordinary coding requests are also routed through the installed project guidance.

The agent drafts a constitution and project brief from defaults, your request, and repo evidence; creates a change; and proceeds through the workflow. It asks only for consequential missing decisions. It prepares releases before asking for any missing deployment approval. You can also stop at verified code and explicitly defer release.

## Skills

| Action | Responsibility |
| --- | --- |
| `asynckit` | Orchestrate idea to release, or resume active work |
| `asynckit-specify` | Define the user problem, scope, decisions, and acceptance criteria; bootstrap empty projects |
| `asynckit-plan` | Choose the solution, UX/boundaries, tests, and release approach |
| `asynckit-task` | Create ordered tasks tied to acceptance criteria |
| `asynckit-implement` | Implement behavior using red → green → refactor |
| `asynckit-verify` | Review acceptance evidence and run relevant test suites |
| `asynckit-release` | Prepare an approved release, deploy with the project's tools, and check health |
| `asynckit-archive` | Retain a concise, honest outcome and clear active work |

Use `$<action>` in Codex and `/<action>` in the other adapters. Names are prefixed to avoid built-in commands such as `/plan`. Individual skills work independently from saved state; later stages require valid earlier stages. Skills follow the host's permissions and existing user authorization. They do not run as a separate background service.

## What is installed

```text
.spec/
  constitution.md               Project principles (editable)
  project.md                    Product facts, stack, commands (editable)
  active.json                   Current change selection
  changes/<id>/
    spec.md                     Intent, scope, acceptance criteria, decisions
    plan.md                     Approach, test strategy, release plan
    tasks.md                    Implementation checklist
    state.json                  Stage signatures and test/release evidence
    verification.md             Acceptance evidence written by the agent
    release.md                  Release preparation/results when applicable
    checks/*.log                Bounded command output, loaded only as needed
  archive/<id>/                 Final records, excluded from normal context
.asynckit/
  config.json                   Selected adapters and kit version
  manifest.json                 Hashes of kit-managed files
  bin/ + src/                   Standalone Node.js helper
  workflows/                    Shared stage instructions, loaded on demand
<selected agent directories>/   Small skill/command entrypoints and guidance
```

Commit these files with your project, including `.asynckit`. An initialized project works without AsyncKit being globally installed:

```sh
node .asynckit/bin/asynckit.mjs status
node .asynckit/bin/asynckit.mjs resume
node .asynckit/bin/asynckit.mjs doctor
```

## Tests and exit checks

Every change gets a concise spec, plan, and task list, including small fixes. Select test layers by risk: unit tests for rules, integration tests for real boundaries, E2E tests for important assembled journeys, and quality checks where applicable. All layers are supported; every layer is not mandatory for every change.

The agent uses the helper to record real commands. For example, from an initialized project with an active change:

```sh
node .asynckit/bin/asynckit.mjs tests require unit,integration,e2e
node .asynckit/bin/asynckit.mjs run unit --red "AC1 exposes the missing behavior" -- npm run test:unit
# Implement the behavior, then rerun the same command:
node .asynckit/bin/asynckit.mjs run unit -- npm run test:unit
```

Expected red commands still exit nonzero. Inspect the assertion to confirm the intended failure. Setup errors, missing executables, timeouts, and source-mutating checks do not establish successful TDD. A justified exception is recorded explicitly with `tests exception --reason "..."`; relevant passing checks are still required.

Checks are quiet by default, saving the first 64 KiB and last 192 KiB of output. Use `--verbose` to stream it. Commands execute without an implicit shell; explicitly use `sh -c '...'`, PowerShell, or another shell if necessary. On Windows, `.cmd` executables such as npm may require `cmd /d /c npm ...`.

The helper validates stage prerequisites, substantive required sections, task completion, acceptance IDs in the verification report, fresh passing evidence for declared layers, and a recorded expected red/green command pair or exception. The agent evaluates actual test quality and product correctness. A passing gate is not a claim that those judgments were independently proven.

A source fingerprint makes test evidence stale after code changes. Git projects use tracked and nonignored files; without Git, common build/cache directories are excluded. Artifacts and kit internals are excluded. External data/services and symlink target contents require appropriate integration/smoke checks. Use isolated test data outside source directories to keep fingerprints meaningful.

## Resume and release

`status` reports the earliest invalidated or unfinished stage. Changing requirements refreshes the spec and downstream stages; source changes require fresh verification. A checkbox is reconciled with code and evidence by the agent. Interrupted changes stay active, and multiple changes can be selected with `change use <id>` or `--change <id>`.

The release skill prepares notes, target, migrations/configuration, rollback, and smoke checks. After actual authorized deployment, the helper records the URL and approval reference, then requires a passing smoke check. Recording approval text does not establish authorization or deploy anything; the host agent must verify actual approval. V1 release records use HTTP(S) deployment or artifact URLs and project-specific commands.

Completed changes archive only after current verification and deployment health checks, or an explicit user-requested release deferral. Deferred releases are reported as deferred, not deployed. Cancelled/incomplete archives require a reason and are used only when the user intends that outcome.

## Safe updates

Run the desired version of AsyncKit against the project. The update command uses the CLI version you are running; it does not download an upgrade itself.

```sh
# From a newer checkout, or a newer installed CLI:
asynckit update --path /path/to/project --dry-run
asynckit update --path /path/to/project
# Add/change selected adapters:
asynckit update --agents codex,cursor
```

Updates preserve `.spec/`, configuration extensions, and user text around managed instruction blocks. They compare installed hashes before changing any managed file. If any managed file has local edits, the whole update stops before writing; preserve the edits or restore the file, then retry. Add project customizations to the constitution/project brief rather than generated skills. Older CLIs refuse to downgrade newer installations. `doctor` identifies missing or modified managed files. If a process is forcibly terminated, remove `.asynckit/lock` only after confirming no helper is running.

## Token use

Only short project routing instructions and skill metadata need to be available initially. Stage instructions, source, and active artifacts are read when relevant. Archives and saved command output stay out of normal context. This reduces workflow overhead; source exploration, test failures, conversation history, and the host agent's behavior still affect total usage.

```sh
node .asynckit/bin/asynckit.mjs context
```

This reports a rough characters/4 estimate for AsyncKit context files, not exact tokens or subscription usage. It does not inspect archives or call a model.

## Development

```sh
npm test                   # Unit, integration, and CLI/package E2E tests
npm run test:unit
npm run test:integration
npm run test:e2e
npm run test:coverage
npm pack                   # Produce the local distributable
```

Tests use isolated temporary projects, local subprocesses, and a local HTTP release fixture. Package tests install the tarball offline. No production systems, agent accounts, or model APIs are used. See [adapter contracts](docs/adapters.md) and [workflow details](docs/workflow.md). Native adapter files are validated against documented formats; live authenticated sessions in the five agent UIs are not covered by this suite.
