# Release and check health

Read `.asynckit/workflows/core.md`. Input: verified source and release plan. Output: actual release evidence or explicit user-requested deferral.

Confirm verify is complete and source unchanged. Prepare `release.md` in the active change with concise release notes, exact target/environment, commands, configuration/migration prerequisites, rollback and post-release smoke checks. Inspect available project tools and provider guidance; do not assume a provider or create paid resources without authorization.

If the user already approved this exact external action, proceed within that scope. Otherwise present the prepared release for approval and pause before deploying, publishing, or making irreversible changes. Do not record approval just because a URL or credential exists. If the user explicitly defers release, run `kit release defer --reason "user decision and context"`, advance release, then archive. Deferral means code complete with release deferred; it must not be described as deployed.

After authorized deployment/publication, record reality with `kit release record --url <actual URL> --approval "actual user approval reference" --rollback "exact recovery steps"`. This command records evidence and does not deploy anything or grant authorization. It supports HTTP(S) release/health URLs; for a release without such a URL, keep it incomplete and report that v1 limitation rather than inventing one.

Then run real post-release checks with `kit run smoke -- <executable> <args>`. Confirm target health and critical journeys, plus migration/data behavior where applicable. A failed check leaves release incomplete. Execute rollback only if already authorized; otherwise prepare recovery and request approval. Do not automatically retry destructive actions.

Update release.md with the observed result and actual URL/version. Run `kit gate release`, then `kit advance release`. The gate requires fresh verification and a passing smoke check recorded after deployment, or an explicit deferral.
