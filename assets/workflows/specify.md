# Specify

Read `.asynckit/workflows/core.md`. Input: the user's idea/change and any existing repository. Output: project guidance where missing and the active change's `spec.md`.

Inspect existing code, manifests, instructions and product documents. For an empty directory, start from the user's idea: define users, problem, core journey and measurable success without pretending that technology choices or market demand are already known. Ask only consequential unresolved questions. Populate `.spec/project.md` with known product context and observed facts. Amend the constitution only for lasting user constraints; don't encode temporary feature details as universal rules.

Use `kit change new "Title" --id <id>` unless resuming the same change. Write concise sections in `spec.md`:
- `## Intent`: audience, problem, intended outcome and relevant primary journey.
- `## Scope`: included behavior, limits and meaningful exclusions.
- `## Acceptance criteria`: observable outcomes with stable `AC1`, `AC2`, … IDs; include important negative/error cases. State UX expectations when applicable.
- `## Decisions`: assumptions, consequential decisions and open questions, or None. Persist unresolved blockers with the helper rather than silently planning past them.

Avoid prematurely prescribing implementation. A small bug fix can have one acceptance criterion. Read back the spec against the user's request and constitution; ensure the stated outcome would solve the request. Run `kit gate specify`, then `kit advance specify`.
