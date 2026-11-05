# Tasks

Read `.asynckit/workflows/core.md`. Input: current spec and plan. Output: ordered checkbox tasks in `tasks.md`.

Confirm plan is current. Divide the work into independently verifiable behavior slices. Each task has a stable task ID, acceptance ID(s), expected outcome and relevant test boundary; paths are useful only when known. Put setup prerequisites first. Within behavior slices, specify red → green → refactor. Include fixtures, negative cases, relevant integration/E2E work, and local verification or release preparation.

Use `- [ ] T1 (AC1): ...`; check a task only after the implementation and its evidence exist. Keep the checklist to implementation and local pre-release work. External deployment and post-release actions belong in the release plan/report, so they don't block the implement gate. Avoid speculative microtasks and avoid duplicating the plan in every item.

For existing tasks, preserve IDs and valid completed work. Reconcile checkmarks with code rather than resetting them. Run `kit gate task`, then `kit advance task`.
