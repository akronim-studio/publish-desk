---
name: publish-desk
description: >-
  Local-first publishing control desk for short-form vertical video (TikTok,
  Instagram Reels, YouTube Shorts, Telegram): shared publish-state.json across
  AI chats, bounded posting-plan.md sync, 00:00 covers, 1-click copy, and OS
  file reveal.
---

# Publish Desk

Use the `publish-desk` plugin (MCP server `publish-desk_publish-desk`) so every AI chat and the side-pane UI share one local source of truth for vertical video releases.

## Data Storage
- **Series SSOT:** `<seriesDir>/publish-state.json` (for example `examples/demo-series/publish-state.json`).
- **Bounded Markdown sync:** when `syncMarkdown` (e.g. `"posting-plan.md"`) is configured on a series, the server updates **only** the snapshot block between `<!-- publish-desk-sync:start -->` and `<!-- publish-desk-sync:end -->`, leaving surrounding notes and tables byte-for-byte intact.

## MCP Tools (`publish-desk_publish-desk`)
1. `open_publish_desk({ seriesDir?, focusClipId? })` — open the control desk in the side pane or full view and optionally focus a specific clip.
2. `get_publish_state({ seriesDir?, platform?, onlyUnposted? })` — fetch summary counts (`done / scheduled / none`) for `TT`, `IG`, `YT`, `TG` and a filtered clip list.
3. `set_publish_status({ seriesDir?, clipId, platform?, status?, platforms? })` — atomically update one or more platform statuses (`none | scheduled | done`) and sync `posting-plan.md`.
4. `upsert_series({ seriesDir, title, baseDir?, syncMarkdown?, syncLocale?, clips })` — connect a new series or refresh clip metadata; existing statuses are preserved automatically unless explicitly overridden.

## Guardrails
- Always read and update release statuses through MCP tools rather than hand-editing `publish-state.json` so UI clicks and agent updates stay in sync.
- `scheduled` and `done` reflect real state on each platform. **Never** publish videos or click final submit buttons in a browser without explicit user confirmation.
