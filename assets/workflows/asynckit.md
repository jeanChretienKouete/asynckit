# Idea to release

Read `.asynckit/workflows/core.md`. Use the user's idea or requested change as scope; this workflow also handles resumed work.

1. Inspect the repository and `kit status --json`. If no change exists or the request describes a separate change, create one. In an empty project, bootstrap through specify; do not assume a framework or deploy target without product context.
2. Load only the workflow for the next stage reported by status: `.asynckit/workflows/<stage>.md`. Complete that stage and its exit check. Continue automatically through specify → plan → task → implement → verify → release → archive while the user's authorization permits.
3. During discovery, clarify the intended audience, user problem, primary journey, success criteria, and constraints only where they cannot be inferred. Plan UX and architecture to the depth the product requires. Prefer the project's established stack; for a new project, select an approach appropriate to the requirements and record consequential assumptions.
4. Iterate during TDD and verification until acceptance criteria and relevant checks pass. If a failure reveals a requirements or architecture issue, repair the owning artifact and refresh affected stages; do not bypass the gates. After three substantially identical failed attempts, change the approach or report the concrete blocker instead of looping.
5. At release, prepare the exact target, release/migration steps, rollback, and smoke checks. Obtain missing approval as the final step before performing external actions. After authorized release, inspect actual health before archive. A failed smoke check leaves release incomplete; use the approved rollback or request authorization for a consequential recovery action.

End with the outcome, relevant verification, release URL or explicit deferral, and any remaining blocker. Do not stream full artifacts into chat. Skills are instructions executed by the host agent, not a separate background agent or a bypass of host permissions.
