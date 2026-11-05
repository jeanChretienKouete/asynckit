# Archive

Read `.asynckit/workflows/core.md`. Input: the current change and its actual outcome. Output: `.spec/archive/<id>/` with intent, decisions, tasks, check evidence and outcome.

For completion, run `kit status` and ensure verification and release (deployed with smoke checks, or explicitly deferred by the user) are complete. Summarize relevant lasting facts in project guidance only if necessary; guidance changes invalidate stage signatures, so refresh affected stages before completion. Do not rewrite the constitution to match a temporary implementation choice.

Run `kit archive --outcome completed`. The helper preserves the final artifacts and evidence, adds a concise outcome report, moves the directory and clears its active pointer. No verification history is fabricated or discarded to reduce size. Avoid copying logs into prose; retain command logs as separate evidence.

If the user cancels or intentionally stops the change before completion, run `kit archive --outcome cancelled --reason "user decision"` or `--outcome incomplete --reason "remaining work"`. Never use these statuses just to sidestep a failed gate or to stop work the user still wants completed. A blocked but still requested change stays active and resumable.

Keep archives out of normal context. Search a specific archived record only when the user requests it or a present decision needs that history. End with the outcome, verification, release URL or explicit deferral, and outstanding limitations.
