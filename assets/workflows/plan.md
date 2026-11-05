# Plan

Read `.asynckit/workflows/core.md`. Input: the active spec and relevant repository boundaries. Output: `plan.md`, established command facts in the project brief, and required test layers.

Confirm specify is complete using status. Explore existing architecture and commands; research unfamiliar or unstable dependencies from official documentation when needed. For a new project, choose the smallest architecture supporting the requirements. Make consequential choices explicit and resolve blockers before implementation.

Write in `plan.md`:
- `## Approach`: chosen architecture, affected boundaries, relevant UX flows/states, persistence/API contracts, dependencies, and migration or compatibility considerations only where applicable.
- `## Test strategy`: map acceptance IDs to useful test boundaries and actual commands. Unit tests cover isolated rules; integration tests exercise real component/storage/service boundaries using isolated fixtures; E2E tests exercise important user journeys through the assembled system. Include failure paths. Explain omitted layers; do not require all layers for every change. Use quality checks for documentation/configuration changes with no runtime behavior.
- `## Release`: target, configuration/secrets names (never values), migration ordering, health checks and rollback, or a proposed deferral for the user to decide.

Declare relevant layers: `kit tests require unit,integration,e2e` (choose only those justified; `quality` is also supported). This selection does not create tests. Do not hardcode a deployment provider without project context. Update `.spec/project.md` with established commands before advancing. Run `kit gate plan`, then `kit advance plan`.
