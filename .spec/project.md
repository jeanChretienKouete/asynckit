# Project brief

AsyncKit v1 is a local Node.js CLI and Markdown skill kit for idea-to-release coding workflows. It targets Codex, Claude Code, OpenCode, Cursor and DeepSeek Harness, selected during initialization. Runtime dependencies: none. Engine: Node.js >=20.11. Package version: 1.0.0.

Implementation: bin entrypoint; focused src modules for CLI, installation, rendering, filesystem transactions, workflow state and gates; shared workflow Markdown under assets/workflows. Native adapters install small stage entrypoints.

Commands: npm test; npm run test:unit; npm run test:integration; npm run test:e2e; npm run test:coverage; npm pack. Tests use temporary workspaces, actual subprocesses, offline package installation and a local HTTP release fixture. CI targets Node 20/22/24 on Ubuntu; local results must name the version actually exercised.

Distribution: local npm tarball. Publishing to a registry and deploying live products require separate user authorization. Adapter formats are based on official docs; authenticated agent UI behavior is not exercised by the local suite.
