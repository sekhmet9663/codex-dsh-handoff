# Changelog

## 0.2.2 - 2026-12-17

- Replaced the HUD brand icons with high-resolution vector marks: OpenAI/Codex knot → DeepSeek whale (white rounded tiles, brand colors, stage-colored rings).
- Preserved the existing handoff dot/progress animations and the `⇄` handoff mark.

## 0.2.1 - 2026-12-17

- Added the `Codex 准备下游简报` stage between DSH session creation and the first DSH turn.
- HUD polling reduced from 1200ms to 600ms.
- Fixed DSH elapsed time: use DSH active work (`llmMs + toolMs`, plus open step while running) instead of `lastPromptAt → lastMessageAt`; label it `DSH mm:ss`.

## 0.2.0 - 2026-12-17

- Two-layer HUD + one-line `下游待命` standby state.
- Downstream provider/model/reasoning selectors via DSH MCP `dsh_info` and `session_set_model`.
- Persisted downstream selection to `~/.codex/dsh-handoff-downstream.json`; AGENTS/skill templates updated to honor it for new handoffs.
- Reliable pending-selection display; refresh button; offline error bar.

## 0.1.1 - 2026-12-17

- Visible `DSH 交接离线` fallback instead of silently hiding the HUD when the extension backend is unavailable.
- Documentation for the stable Node runtime and upgrade resilience.

## 0.1.0 - 2026-12-16

- Initial DSH handoff HUD, Codex++ manager page, and read-only DSH session projection backend.
- First packaging of the optional DSH handoff task tree and agent instruction templates for public release.
