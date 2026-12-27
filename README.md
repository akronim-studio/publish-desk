# Publish Desk

Local-first **MCP App** (`SEP-1865`) publishing control desk for short-form vertical video series across **TikTok**, **Instagram Reels**, **YouTube Shorts**, and **Telegram**.

One local `publish-state.json` file shared between your side-pane UI and every AI chat — no cloud accounts, no OAuth, no monthly scheduler fees.

**[Live Interactive Demo & Case Study →](https://publish-desk-bv9.pages.dev)** · [По-русски ниже](#русский)

---

## Why Publish Desk

Publishing a 20–30 clip vertical video batch across 4 platforms creates 100+ status cells. Spreadsheets drift, new AI chats forget what was already uploaded, and SaaS schedulers charge `$20–50/mo` just to track local MP4 files and captions.

Publish Desk keeps everything local:
- **Shared SSOT (`publish-state.json`):** click status chips (`none → scheduled → done`) in the UI or ask your AI agent via MCP — both read and write the exact same file atomically.
- **Bounded Markdown sync:** optionally mirrors a compact status table inside `posting-plan.md` strictly between `<!-- publish-desk-sync:start -->` and `<!-- publish-desk-sync:end -->`, leaving your notes untouched.
- **3-step publishing card:** Video file (copy path + reveal in Finder/Explorer/folder) → Caption (1-click copy) → Pinned comment (1-click copy).
- **00:00 cover previews:** reads local cover PNG/JPG/WebP or extracts frame `00:00` via `ffmpeg` (`sips` on macOS, with zero-binary fallback for small covers).
- **Host-native theming & `EN / RU` toggle:** adapts to light/dark host variables and ships as a single self-contained HTML bundle under strict CSP (`default-src 'none'`).

## What It Does and Doesn't Do

- **Does:** track release statuses across `TT / IG / YT / TG`, switch between multiple video series, filter unposted queues, reveal local MP4 files safely inside `seriesDir`, and sync bounded Markdown snapshots.
- **Does not:** connect to social media APIs, auto-publish videos, collect analytics, or send any files off your machine. Final publishing stays 100% human-in-the-loop.

---

## Quick Start

Requires [Node.js](https://nodejs.org) 20+.

### Option A: Antigravity Plugin

```bash
git clone https://github.com/akronim-studio/publish-desk.git \
  ~/.gemini/config/plugins/publish-desk
cd ~/.gemini/config/plugins/publish-desk
npm ci && npm run build
```

Or download a prebuilt `publish-desk-vX.Y.Z.zip` from [GitHub Releases](https://github.com/akronim-studio/publish-desk/releases) and extract it into `~/.gemini/config/plugins/` (the archive already contains the top-level `publish-desk/` directory).

Optional auto-discovery of series folders containing `publish-state.json`:

```bash
export PUBLISH_DESK_DISCOVER_ROOT="$HOME/videos"
```

### Option B: Any MCP Apps Host (SEP-1865)

Clone and build anywhere, then register the stdio server in your MCP client config:

```json
{
  "mcpServers": {
    "publish-desk": {
      "command": "node",
      "args": [
        "/path/to/publish-desk/dist/server.mjs",
        "--data_dir=/path/to/publish-desk/.data",
        "--discover_root=/path/to/your/videos"
      ]
    }
  }
}
```

---

## MCP Tools

| Tool | Visibility | Purpose |
| :--- | :--- | :--- |
| `open_publish_desk` | Model + App | Opens the control desk UI (`ui://publish-desk/app.html`) with Antigravity `aux_pane` and `global` entrypoints |
| `get_publish_state` | Model + App | Returns per-platform summary counts and filtered clip queues (`platform`, `onlyUnposted`) |
| `set_publish_status` | Model + App | Atomically updates one or more platform statuses (`none \| scheduled \| done`) and syncs Markdown |
| `upsert_series` | Model + App | Registers or updates a series in `publish-state.json` while preserving existing clip statuses |
| `app_get_state` | App-only | Reads the latest state from disk when the UI refreshes or switches series |
| `app_get_thumbs` | App-only | Returns cached `108×192` cover data URIs (`sips` / `ffmpeg` / small-cover direct fallback) |
| `app_set_status` | App-only | Persists chip clicks from the UI atomically |
| `app_reveal_file` | App-only | Validates lexical + realpath containment inside `seriesDir` and reveals the file in Finder / Explorer / folder |

---

## Architecture

```text
AI Agent / MCP Host  <── JSON-RPC stdio ──>  server/index.ts + server/store.ts
                                                │                    │
                                        postMessage (app_*)    atomic tmp+fsync+rename
                                                │                    ▼
                                     web/desk.ts (DeskTransport)   publish-state.json
                                       ├── McpAppTransport         + posting-plan.md sync
                                       └── DemoTransport (site/)
```

- **Shared UI Engine:** `web/desk.ts` runs against `DeskTransport`, so the production single-file MCP App (`dist/index.html`) and the interactive browser case study (`site/`) render the exact same component.
- **Security:** atomic writes (`tmp` + `fsync` + `rename`), strict path traversal + symlink escape validation via `fs.realpathSync`, and zero external URLs inside `dist/index.html`.

---

## Development

```bash
npm install
npm run build        # typecheck + single-file MCP App UI + server bundle
npm run build:site   # build interactive case-study website -> dist-site/
npm test             # unit + MCP stdio integration + demo transport + hygiene tests
npm run check:pii    # verify zero machine paths, tokens, or CSP violations
npm run pack:plugin  # stage distributable plugin bundle -> release/
```

---

## Русский

Локальный пульт публикации вертикальных роликов (**TikTok, Reels, Shorts, Telegram**) в формате открытого стандарта **MCP Apps (SEP-1865)**.

- Единый файл `publish-state.json` синхронизирует статусы между боковой панелью и всеми чатами с AI-агентом.
- Автоматически обновляет сводку статусов в `posting-plan.md` строго между маркерами `<!-- publish-desk-sync:start/end -->`, не трогая ваши заметки.
- Переключатель языка `EN / RU` встроен прямо в интерфейс.
- **[Открыть живое демо в браузере →](https://publish-desk-bv9.pages.dev)**

---

Designed & built by [David Akronim](https://akronim-studio.pages.dev) · MIT License.
