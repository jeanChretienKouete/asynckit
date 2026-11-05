# AsyncKit v1

## Intent
Turn product ideas and coding requests into maintained specs, plans, tasks, tested code and prepared releases with little routine human intervention. Fit subscription-based coding agent use through selective context loading.

## Scope
A complete local CLI, editable artifacts, agent skill workflows, five selectable adapters, deterministic workflow/evidence checks, safe updates, documentation and tests. Use each project's actual stack and deployment tools. No embedded model API, autonomous background service, registry publication or authenticated agent provisioning.

## Acceptance criteria
- AC1: Initialize an empty/existing directory offline, install only selected adapters and preserve existing project instructions.
- AC2: Supply independently invocable stage skills and an idea-to-release orchestrator with constitution/project bootstrap and TDD guidance.
- AC3: Enforce structural exit checks and require actual, fresh passing command evidence with red/green or a justified exception.
- AC4: Resume at the earliest invalidated stage, reconcile tasks, and support multiple active change directories without losing work.
- AC5: Preflight safe updates, reject local conflicts/downgrades, preserve project-owned files and roll back ordinary I/O failures.
- AC6: Keep archives and noisy logs out of ordinary context; archive growth must not increase reported context.
- AC7: Record only authorized releases, require real post-release smoke evidence, support explicit deferral and honest cancelled/incomplete outcomes.
- AC8: Distribute a tested npm package whose initialized projects work without the original/global installation.

## Decisions
Shared Markdown workflows with native adapters selected by asynckit init. Namespace action names as asynckit-<stage> to avoid native /plan conflicts; Codex uses $skill syntax. Use Node built-ins and no runtime dependencies. Keep native adapter UI testing distinct from generated-file and helper verification. No unresolved product decisions for this v1.
