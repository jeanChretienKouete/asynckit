# Implement with TDD

Read `.asynckit/workflows/core.md`. Input: current spec, plan, tasks and repository. Output: tested code and updated tasks/check evidence. Confirm task is current with status; implement only the authorized scope.

For each behavior slice:
1. Write a regression/acceptance test that demonstrates the missing behavior. Exercise the real boundary at the chosen layer. Establish the fixture/environment separately so an environment failure is not mistaken for the intended red state.
2. Run `kit run unit --red "AC1: expected missing behavior" -- <executable> <args>` (use the relevant layer). Inspect the failure: it must fail for the intended assertion. `--red` records that expectation; a failing command still exits nonzero. Never label a crash, missing executable, timeout, or unrelated failure as successful TDD evidence.
3. Implement the smallest complete behavior. Rerun the same command through `kit run <layer> -- <executable> <args>` until it passes. Refactor and rerun affected checks. Record significant implementation decisions in the plan if the approach changes.
4. Mark the task complete only after inspecting the code and test results. Continue with the next slice. The helper retains red/green history and caps individual saved logs; do not paste logs into artifacts.

For a justified exception (e.g. pure refactor already covered by regression tests), record `kit tests exception --reason "specific explanation"` and still run relevant checks. Do not use it to avoid ordinary behavior TDD. Shell pipelines require an explicit shell command such as `sh -c '...'`; the helper otherwise executes argument arrays without shell interpolation.

On an interruption, leave actual task status and the next action. Run `kit gate implement`, then `kit advance implement`. Passing this stage alone does not mean release readiness; continue to verify.
