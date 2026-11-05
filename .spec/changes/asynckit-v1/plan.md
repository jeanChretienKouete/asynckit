# Plan

## Approach
Use a dependency-free ES module CLI. Install project-owned guidance separately from hash-tracked runtime/workflow files and native adapter entrypoints. Maintain change state, structural gates, content signatures and bounded real-command logs. Shared instructions handle product/UX/architecture judgments and authorization; helper checks evidence invariants. Add usage docs and versioned npm distribution.

## Test strategy
Unit: IDs, document/task parsing, freshness verdicts and rollback/path invariants. Integration: initialization/update preservation, adapter contracts, state gates/resume, actual process failures/timeouts/output limits and archive behavior. E2E: standalone CLI, approved local HTTP release checks, newer-version upgrade, local-edit conflicts, offline packed npm installation and context independence from archive size. Validate generated SKILL.md frontmatter using the skill validator, and exercise the interactive init prompt. Check supported older Node compatibility where available.

## Release
Prepare a local npm tarball and usage instructions. Do not publish the package or deploy an external service without explicit authorization. The local automated suite does not certify live authenticated sessions in the five agent UIs; disclose that limitation. Keep the source checkout and tarball available for review.
