# Handoff Tasks

A right-sidebar navigator for Codex → DSH handoffs.

It derives a virtual folder tree from the existing Session list and Workspace snapshots:

- **Workspace** — a DSH Workspace such as `Codex Project`.
- **Task folder** — a root Session whose title starts with `Codex → DSH · `.
- **Conversations** — the main Session and every subagent Session under it, using the existing `subagentCatalog` projection.

Archived handoffs remain visible in the tree with an `Archived` badge. Clicking an archived conversation first unarchives it, then opens it.

The plugin is read-only apart from opening conversations and unarchiving an archived task on click. It sends no model request, writes no Session event, and stores no plugin state.
