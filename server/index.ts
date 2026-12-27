import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  PLATFORM_KEYS,
  type DeskPayload,
  type PlatformKey,
  type PlatformStatusMap,
  type SyncLocale,
  type UpsertClipInput,
} from '../shared/types.js';
import {
  computeSummaryCounts,
  getThumbDataUris,
  isValidPlatformKey,
  isValidPublishStatus,
  loadSeriesState,
  revealPathInFileManager,
  saveClipStatus,
  tryLoadSeriesState,
  upsertSeries,
  validateClipFilePath,
} from './store.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const APP_URI = 'ui://publish-desk/app.html';
const APP_HTML_PATH = process.env.PUBLISH_DESK_HTML || path.join(__dirname, 'index.html');

const dataDirArg = process.argv.find((a) => a.startsWith('--data_dir='));
const versionArg = process.argv.find((a) => a.startsWith('--version='));
const discoverArg = process.argv.find((a) => a.startsWith('--discover_root='));

const rawVersion = versionArg ? versionArg.slice('--version='.length) : '';
const SERVER_VERSION = /^\d+\.\d+\.\d+/.test(rawVersion) ? rawVersion : '1.0.0';
const DATA_DIR = dataDirArg ? dataDirArg.slice('--data_dir='.length) : path.join(__dirname, '.data');
const DISCOVER_ROOT = discoverArg ? discoverArg.slice('--discover_root='.length) : undefined;

fs.mkdirSync(DATA_DIR, { recursive: true });

const PANE_META = {
  ui: {
    resourceUri: APP_URI,
    visibility: ['model', 'app'],
  },
  'com.google.antigravity/ui': {
    entrypoints: [
      { type: 'aux_pane', title: 'Publish Desk' },
      { type: 'global', title: 'Publish Desk' },
    ],
  },
};

const MODEL_AND_APP_META = {
  ui: {
    visibility: ['model', 'app'],
  },
};

const APP_ONLY_META = {
  ui: {
    visibility: ['app'],
  },
};

const UI_RESOURCE_META = {
  ui: {
    prefersBorder: false,
  },
};

function formatSummaryLine(payload: DeskPayload): string {
  if (!payload.state) {
    return 'Publish Desk · No series registered yet. Call upsert_series to connect your first vertical video series.';
  }
  const counts = computeSummaryCounts(payload.state);
  const parts = PLATFORM_KEYS.map(
    (k) => `${k}: ${counts.platforms[k].done}✓/${counts.platforms[k].scheduled}sched`
  );
  return `Publish Desk · ${payload.state.title} (${counts.allDone}/${counts.total} closed) · ${parts.join(' · ')}`;
}

function asString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() ? value.trim() : undefined;
}

const server = new Server(
  { name: 'publish-desk', version: SERVER_VERSION },
  { capabilities: { tools: {}, resources: {} } }
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: 'Publish Desk',
      description:
        'Local-first publishing control desk for short-form vertical video (TT/IG/YT/TG): 00:00 cover previews, platform statuses, 1-click copy, and file-manager reveal.',
      mimeType: 'text/html;profile=mcp-app',
      _meta: UI_RESOURCE_META,
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
  if (req.params.uri !== APP_URI) {
    throw new Error(`Unknown resource URI: ${req.params.uri}`);
  }
  const html = fs.readFileSync(APP_HTML_PATH, 'utf8');
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: html,
        _meta: UI_RESOURCE_META,
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'open_publish_desk',
      title: 'Publish Desk',
      description:
        'Opens the local-first publishing control desk (TikTok, Reels, Shorts, Telegram) in the side pane or full view. All arguments are optional.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: {
            type: 'string',
            description: 'Path to a series directory containing publish-state.json (optional).',
          },
          focusClipId: {
            type: 'string',
            description: 'Clip ID (e.g. "07") to focus immediately.',
          },
        },
      },
      _meta: PANE_META,
    },
    {
      name: 'get_publish_state',
      title: 'Get publish statuses',
      description:
        'Returns per-platform summary counts (done / scheduled / none) for TT, IG, YT, TG and a filtered clip list from publish-state.json.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: { type: 'string', description: 'Path to a series directory (optional).' },
          platform: {
            type: 'string',
            enum: ['TT', 'IG', 'YT', 'TG'],
            description: 'Optional platform filter.',
          },
          onlyUnposted: {
            type: 'boolean',
            description: 'Return only clips not yet marked done on the selected platform (or across all 4).',
          },
        },
      },
      _meta: MODEL_AND_APP_META,
    },
    {
      name: 'set_publish_status',
      title: 'Update clip publish status',
      description:
        'Atomically updates publish status (none / scheduled / done) for one or more platforms (TT, IG, YT, TG) and syncs the bounded markdown snapshot block.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: { type: 'string', description: 'Path to a series directory (optional).' },
          clipId: { type: 'string', description: 'Clip ID, e.g. "07".' },
          platform: {
            type: 'string',
            enum: ['TT', 'IG', 'YT', 'TG'],
            description: 'Single platform to update.',
          },
          status: {
            type: 'string',
            enum: ['none', 'scheduled', 'done'],
            description: 'New status for the specified platform.',
          },
          platforms: {
            type: 'object',
            description: 'Batch platform status update: { TT?, IG?, YT?, TG? }.',
            properties: {
              TT: { type: 'string', enum: ['none', 'scheduled', 'done'] },
              IG: { type: 'string', enum: ['none', 'scheduled', 'done'] },
              YT: { type: 'string', enum: ['none', 'scheduled', 'done'] },
              TG: { type: 'string', enum: ['none', 'scheduled', 'done'] },
            },
          },
        },
        required: ['clipId'],
      },
      _meta: MODEL_AND_APP_META,
    },
    {
      name: 'upsert_series',
      title: 'Connect or update a series',
      description:
        'Creates or updates <seriesDir>/publish-state.json. Existing clip statuses are preserved automatically unless explicitly overridden.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: { type: 'string', description: 'Path to the series folder (e.g. ./series/001-launch).' },
          seriesId: { type: 'string', description: 'Short series ID (defaults to folder basename).' },
          title: { type: 'string', description: 'Display title for the desk header.' },
          baseDir: {
            type: 'string',
            description: 'Directory containing exported MP4 files (defaults to <seriesDir>/out).',
          },
          syncMarkdown: {
            type: 'string',
            description: 'Relative path to a markdown plan inside seriesDir (e.g. "posting-plan.md").',
          },
          syncLocale: {
            type: 'string',
            enum: ['en', 'ru'],
            description: 'Language for the auto-synced markdown snapshot block (defaults to "en").',
          },
          clips: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                id: { type: 'string' },
                file: { type: 'string' },
                dur: { type: 'string' },
                size: { type: 'string' },
                title: { type: 'string' },
                desc: { type: 'string' },
                pin: { type: 'string' },
                coverFile: { type: 'string' },
                scheduledAt: { type: 'string' },
                status: {
                  type: 'object',
                  properties: {
                    TT: { type: 'string', enum: ['none', 'scheduled', 'done'] },
                    IG: { type: 'string', enum: ['none', 'scheduled', 'done'] },
                    YT: { type: 'string', enum: ['none', 'scheduled', 'done'] },
                    TG: { type: 'string', enum: ['none', 'scheduled', 'done'] },
                  },
                },
              },
              required: ['id', 'file', 'dur', 'size', 'title', 'desc', 'pin'],
            },
          },
        },
        required: ['seriesDir', 'title', 'clips'],
      },
      _meta: MODEL_AND_APP_META,
    },
    // App-only tools (hidden from model)
    {
      name: 'app_get_state',
      title: 'Load Publish Desk state',
      description: 'App-only: reads latest publish-state.json from disk.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: { type: 'string' },
        },
      },
      _meta: APP_ONLY_META,
    },
    {
      name: 'app_get_thumbs',
      title: 'Load Publish Desk thumbnails',
      description: 'App-only: returns cached 108x192 JPEG or direct cover data URIs for all clips.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: { type: 'string' },
        },
      },
      _meta: APP_ONLY_META,
    },
    {
      name: 'app_set_status',
      title: 'Save clip statuses from Publish Desk UI',
      description: 'App-only: atomically persists TT/IG/YT/TG statuses to publish-state.json.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: { type: 'string' },
          clipId: { type: 'string' },
          status: {
            type: 'object',
            properties: {
              TT: { type: 'string', enum: ['none', 'scheduled', 'done'] },
              IG: { type: 'string', enum: ['none', 'scheduled', 'done'] },
              YT: { type: 'string', enum: ['none', 'scheduled', 'done'] },
              TG: { type: 'string', enum: ['none', 'scheduled', 'done'] },
            },
          },
        },
        required: ['seriesDir', 'clipId', 'status'],
      },
      _meta: APP_ONLY_META,
    },
    {
      name: 'app_reveal_file',
      title: 'Reveal clip video in file manager',
      description: 'App-only: validates clip path inside seriesDir (including symlinks) and reveals it in OS file manager.',
      inputSchema: {
        type: 'object',
        properties: {
          seriesDir: { type: 'string' },
          clipId: { type: 'string' },
        },
        required: ['seriesDir', 'clipId'],
      },
      _meta: APP_ONLY_META,
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const name = req.params.name;
  const args = (req.params.arguments ?? {}) as Record<string, unknown>;

  try {
    switch (name) {
      case 'open_publish_desk': {
        const loaded = tryLoadSeriesState(DATA_DIR, asString(args.seriesDir), DISCOVER_ROOT);
        const focusClipId = asString(args.focusClipId);
        const payload: DeskPayload = {
          state: loaded.state,
          seriesList: loaded.seriesList,
          mtimeMs: loaded.mtimeMs,
          ...(focusClipId ? { focusClipId } : {}),
          serverVersion: SERVER_VERSION,
          osPlatform: process.platform,
        };
        return {
          content: [{ type: 'text', text: formatSummaryLine(payload) }],
          structuredContent: payload,
        };
      }

      case 'get_publish_state': {
        const loaded = loadSeriesState(DATA_DIR, asString(args.seriesDir), DISCOVER_ROOT);
        const platformRaw = asString(args.platform);
        let platform: PlatformKey | undefined;
        if (platformRaw) {
          if (!isValidPlatformKey(platformRaw)) {
            throw new Error(`Unknown platform "${platformRaw}". Expected TT, IG, YT, or TG.`);
          }
          platform = platformRaw;
        }
        const onlyUnposted = Boolean(args.onlyUnposted);
        const counts = computeSummaryCounts(loaded.state);
        const clips = loaded.state.clips
          .filter((clip) => {
            if (!onlyUnposted) return true;
            if (platform) return clip.status[platform] !== 'done';
            return PLATFORM_KEYS.some((k) => clip.status[k] !== 'done');
          })
          .map((clip) => ({
            id: clip.id,
            title: clip.title,
            file: clip.file,
            status: clip.status,
            ...(clip.scheduledAt ? { scheduledAt: clip.scheduledAt } : {}),
            ...(clip.updatedAt ? { updatedAt: clip.updatedAt } : {}),
          }));
        const result = {
          seriesId: loaded.state.seriesId,
          title: loaded.state.title,
          seriesDir: loaded.state.seriesDir,
          updatedAt: loaded.state.updatedAt,
          total: counts.total,
          allDone: counts.allDone,
          platforms: counts.platforms,
          filter: { platform: platform ?? 'ALL', onlyUnposted },
          clips,
        };
        return {
          content: [{ type: 'text', text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
        };
      }

      case 'set_publish_status': {
        const clipId = asString(args.clipId);
        if (!clipId) throw new Error('clipId is required');
        const patch: Partial<PlatformStatusMap> = {};
        if (args.platform !== undefined || args.status !== undefined) {
          if (!isValidPlatformKey(args.platform)) {
            throw new Error('platform must be one of TT, IG, YT, TG');
          }
          if (!isValidPublishStatus(args.status)) {
            throw new Error('status must be one of none, scheduled, done');
          }
          patch[args.platform] = args.status;
        }
        if (args.platforms && typeof args.platforms === 'object' && !Array.isArray(args.platforms)) {
          for (const [key, val] of Object.entries(args.platforms as Record<string, unknown>)) {
            if (val === undefined) continue;
            if (!isValidPlatformKey(key)) throw new Error(`Unknown platform "${key}"`);
            if (!isValidPublishStatus(val)) throw new Error(`Invalid status "${String(val)}"`);
            patch[key] = val;
          }
        }
        const saved = saveClipStatus(DATA_DIR, asString(args.seriesDir), clipId, patch, DISCOVER_ROOT);
        const counts = computeSummaryCounts(saved.state);
        const result = {
          seriesId: saved.state.seriesId,
          seriesDir: saved.state.seriesDir,
          clipId: saved.clip.id,
          title: saved.clip.title,
          status: saved.clip.status,
          updatedAt: saved.clip.updatedAt,
          syncedMarkdown: saved.syncedMarkdown,
          summary: counts,
        };
        return {
          content: [
            {
              type: 'text',
              text: `Updated #${saved.clip.id} (${saved.clip.title}): TT=${saved.clip.status.TT}, IG=${saved.clip.status.IG}, YT=${saved.clip.status.YT}, TG=${saved.clip.status.TG}. Closed: ${counts.allDone}/${counts.total}.`,
            },
          ],
          structuredContent: result,
        };
      }

      case 'upsert_series': {
        const seriesDir = asString(args.seriesDir);
        const title = asString(args.title);
        if (!seriesDir || !title) throw new Error('seriesDir and title are required');
        if (!Array.isArray(args.clips)) throw new Error('clips must be an array');
        const syncLocaleRaw = asString(args.syncLocale);
        const syncLocale: SyncLocale | undefined =
          syncLocaleRaw === 'en' || syncLocaleRaw === 'ru' ? syncLocaleRaw : undefined;
        const upserted = upsertSeries(DATA_DIR, {
          seriesDir,
          title,
          ...(asString(args.seriesId) ? { seriesId: asString(args.seriesId) } : {}),
          ...(asString(args.baseDir) ? { baseDir: asString(args.baseDir) } : {}),
          ...(asString(args.syncMarkdown) ? { syncMarkdown: asString(args.syncMarkdown) } : {}),
          ...(syncLocale ? { syncLocale } : {}),
          clips: args.clips as UpsertClipInput[],
        });
        const counts = computeSummaryCounts(upserted.state);
        const result = {
          seriesId: upserted.state.seriesId,
          title: upserted.state.title,
          seriesDir: upserted.state.seriesDir,
          baseDir: upserted.state.baseDir,
          clipCount: upserted.state.clips.length,
          syncedMarkdown: upserted.syncedMarkdown,
          summary: counts,
        };
        return {
          content: [
            {
              type: 'text',
              text: `Upserted series "${upserted.state.title}" (${upserted.state.clips.length} clips) at ${upserted.state.seriesDir}.`,
            },
          ],
          structuredContent: result,
        };
      }

      case 'app_get_state': {
        const loaded = tryLoadSeriesState(DATA_DIR, asString(args.seriesDir), DISCOVER_ROOT);
        const payload: DeskPayload = {
          state: loaded.state,
          seriesList: loaded.seriesList,
          mtimeMs: loaded.mtimeMs,
          serverVersion: SERVER_VERSION,
          osPlatform: process.platform,
        };
        return {
          content: [{ type: 'text', text: formatSummaryLine(payload) }],
          structuredContent: payload,
        };
      }

      case 'app_get_thumbs': {
        const loaded = tryLoadSeriesState(DATA_DIR, asString(args.seriesDir), DISCOVER_ROOT);
        if (!loaded.state) {
          return {
            content: [{ type: 'text', text: '0 thumbnails loaded' }],
            structuredContent: { thumbs: {}, seriesDir: '' },
          };
        }
        const thumbs = await getThumbDataUris(DATA_DIR, loaded.state);
        return {
          content: [{ type: 'text', text: `${Object.keys(thumbs).length} thumbnails loaded` }],
          structuredContent: { thumbs, seriesDir: loaded.state.seriesDir },
        };
      }

      case 'app_set_status': {
        const seriesDir = asString(args.seriesDir);
        const clipId = asString(args.clipId);
        if (!seriesDir || !clipId) throw new Error('seriesDir and clipId are required');
        if (!args.status || typeof args.status !== 'object' || Array.isArray(args.status)) {
          throw new Error('status object is required');
        }
        const saved = saveClipStatus(
          DATA_DIR,
          seriesDir,
          clipId,
          args.status as Partial<PlatformStatusMap>,
          DISCOVER_ROOT
        );
        const result = {
          clip: saved.clip,
          mtimeMs: saved.mtimeMs,
          updatedAt: saved.state.updatedAt,
          syncedMarkdown: saved.syncedMarkdown,
        };
        return {
          content: [{ type: 'text', text: `Saved #${saved.clip.id}` }],
          structuredContent: result,
        };
      }

      case 'app_reveal_file': {
        const seriesDir = asString(args.seriesDir);
        const clipId = asString(args.clipId);
        if (!seriesDir || !clipId) throw new Error('seriesDir and clipId are required');
        const loaded = loadSeriesState(DATA_DIR, seriesDir, DISCOVER_ROOT);
        const { clip, absPath } = validateClipFilePath(loaded.state, clipId);
        await revealPathInFileManager(absPath);
        const result = { ok: true, file: clip.file };
        return {
          content: [{ type: 'text', text: `Revealed ${clip.file}` }],
          structuredContent: result,
        };
      }

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return {
      content: [{ type: 'text', text: message }],
      isError: true,
    };
  }
});

const transport = new StdioServerTransport();
await server.connect(transport);
