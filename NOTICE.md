# Notices and attributions

This project is an independent community integration for Codex++, OpenAI Codex
and DeepSeek Harness. It is not affiliated with, endorsed by, or sponsored by
OpenAI, DeepSeek, Codex++, or DeepSeek Harness.

## Brand marks

The HUD uses the following marks only to identify the upstream and downstream
agents in the handoff bar:

- **OpenAI / Codex knot** - vector source from
  [Simple Icons](https://github.com/simple-icons/simple-icons), tag `13.21.0`,
  `icons/openai.svg`; copied to `extension/dsh-handoff/assets/openai.svg`.
- **DeepSeek whale** - vector source from
  [Simple Icons](https://github.com/simple-icons/simple-icons), `develop`
  branch at the time of packaging (2026-12-17), `icons/deepseek.svg`; copied to
  `extension/dsh-handoff/assets/deepseek.svg`.

The marks remain the trademarks of their respective owners. Simple Icons
distributes the SVG paths under CC0; trademark rights are separate. If you fork
or redistribute this project, keep this notice and do not imply endorsement.

## Software

- **Codex++** is a separate application that provides the `user_scripts`
  extension runtime. Its executable and source are not bundled here.
- **OpenAI Codex** is a separate application. Its executable, Node runtime and
  authentication are not bundled here.
- **DeepSeek Harness (DSH)** and **dsh-as-mcp** are separate software. They are
  not bundled here; `dsh-as-mcp` is a prerequisite for the downstream selector.
- `optional/dsh-handoff-tasks` is part of this project and is distributed under
  the same MIT license unless a file says otherwise.

## Optional third-party tools (not bundled)

The installation guide may mention other community extensions (for example
`agent-flow`, `usage-statusline`, `smart-compact` or `desktop-notify`). They are
not included in this repository or its release archive; check their respective
licenses and permissions before installing them.
