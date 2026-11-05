# Verify

Read `.asynckit/workflows/core.md`. Input: implemented change, spec, plan, tasks and test evidence. Output: fresh check records and `verification.md` in the active change.

Confirm implement is current. Review the code against the acceptance criteria and constitution. Check relevant error paths, integration boundaries, UX/accessibility, configuration and migration effects. Fix discovered defects and rerun affected tests. Run every declared test layer through `kit run <layer> -- <executable> <args>` against the final source. Add broad regression/build/lint checks where justified, using `quality` and listing it in required layers when it is a release prerequisite.

Write `verification.md` with `## Acceptance evidence`: for each AC ID, reference the actual test, command/log, or concrete manual observation demonstrating it. Record any uncovered behavior as a blocker, not a pass. Add `## Review` with relevant findings and resolutions. Keep this report short; logs live under checks/.

The helper verifies declared layers have fresh passing evidence for the current source and checks for an expected red-to-green command pair or a recorded TDD exception. It cannot prove test quality, user approval, or that all meaningful scenarios were covered; assess those directly. Generated build outputs and changes in external systems may need additional checks beyond source fingerprints. If code, project guidance, or acceptance criteria change, follow status back to the earliest invalidated stage, then refresh verification.

Run `kit gate verify`, then `kit advance verify`. Report actual outcomes without claiming unrun browser, hosted, or provider checks.
