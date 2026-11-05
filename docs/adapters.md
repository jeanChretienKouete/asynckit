# Agent adapters

Select adapters during `asynckit init`, or change the selection with `asynckit update --agents ...`. Select multiple only when you use them. All skill entrypoints load the same project-local workflow files, so they do not maintain competing copies of the lifecycle.

| Adapter ID | Skills | Startup guidance | Invocation |
| --- | --- | --- | --- |
| `codex` | `.agents/skills/<name>/SKILL.md` | Managed block in `AGENTS.md` | `$asynckit`, `$asynckit-plan`, etc. |
| `claude` | `.claude/skills/<name>/SKILL.md` | Managed block in `CLAUDE.md` | `/asynckit`, `/asynckit-plan`, etc. |
| `opencode` | `.opencode/skills/<name>/SKILL.md` | Managed block in `AGENTS.md` | Explicit wrappers in `.opencode/commands/` provide `/asynckit[-stage]` |
| `cursor` | `.cursor/skills/<name>/SKILL.md` | `.cursor/rules/asynckit.mdc` | `/asynckit[-stage]` |
| `dsh` | `.dsh/skills/<name>/SKILL.md` | Managed block in `AGENTS.md` | `/asynckit[-stage]` with DSH skill plugins enabled |

Every `SKILL.md` has an Agent Skills name and short description, then a pointer to its stage instructions. Paths inside those instructions are explicitly project-relative. The `asynckit` skill is the orchestrator; individual names are prefixed to avoid host commands such as DSH's `/plan`. Codex's explicit skill syntax is `$name`; do not assume every client exposes custom `/name` commands identically.

The DSH adapter expects the local skill filesystem provider, skill registry, model skill tool and user skill UI plugins to be enabled by the selected Harness profile. AsyncKit installs skills rather than rewriting your DSH profile. Restart or reload the agent when new skills are not discovered. Skills remain naturally discoverable; AsyncKit does not disable model invocation to enforce approval. Approval is checked immediately before the external action.

When multiple adapters are selected, hosts that discover compatible directories may see equivalent definitions of the same name. Their native precedence rules select a definition; all point to the same workflow. Shared AGENTS guidance is installed once. Removing an adapter removes its unmodified managed files; user text around root instruction blocks is retained.

Documentation checked for v1 (2026-11-05):

- [OpenAI: build skills](https://learn.chatgpt.com/docs/build-skills)
- [Claude Code: skills](https://code.claude.com/docs/en/skills)
- [OpenCode: skills](https://opencode.ai/docs/skills/) and [commands](https://opencode.ai/docs/commands/)
- [Cursor: skills](https://cursor.com/help/customization/skills)
- [DSH: local skill discovery](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/skill/skill-filesystem/README.md), [user invocation](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/client/ui-skill/README.md), and [reserved plan command](https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/plan/plan-mode/README.md)

Automated tests validate installed paths, names, pointers, standalone runtime, selected-adapter behavior and update integrity. They do not launch authenticated host applications or certify their future versions. If a host changes its format, update that adapter and test its discovery before shipping a new kit version.
