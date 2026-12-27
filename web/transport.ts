import {
  App,
  applyDocumentTheme,
  applyHostStyleVariables,
} from '@modelcontextprotocol/ext-apps';
import type { ClipEntry, DeskPayload, PlatformStatusMap } from '../shared/types.js';
import { detectInitialLocale, type Locale } from './i18n.js';

export interface DeskTransportHandlers {
  onPayload: (payload: DeskPayload) => void;
  onThemeChange?: (theme: 'dark' | 'light', vars?: Record<string, string>) => void;
  onLocaleDetected?: (locale: Locale) => void;
}

export interface SaveStatusResult {
  clip: ClipEntry;
  mtimeMs: number;
  updatedAt: string;
  syncedMarkdown: boolean;
}

export interface RevealResult {
  ok: boolean;
  flashLabel?: string;
  copyCommand?: string;
}

export interface DeskTransport {
  readonly mode: 'mcp' | 'demo';
  connect(handlers: DeskTransportHandlers): Promise<void>;
  getState(seriesDir?: string): Promise<DeskPayload>;
  getThumbs(seriesDir: string): Promise<Record<string, string>>;
  setStatus(seriesDir: string, clipId: string, status: Partial<PlatformStatusMap>): Promise<SaveStatusResult>;
  revealFile(seriesDir: string, clipId: string, fullPath: string, osPlatform?: string): Promise<RevealResult>;
}

export class McpAppTransport implements DeskTransport {
  readonly mode = 'mcp' as const;
  private readonly app = new App({ name: 'Publish Desk', version: '1.0.0' }, {});

  async connect(handlers: DeskTransportHandlers): Promise<void> {
    // Register handlers BEFORE connect() so no initial notification is missed.
    this.app.ontoolresult = (result) => {
      const sc = (result as { structuredContent?: DeskPayload })?.structuredContent;
      if (sc && 'state' in sc) {
        handlers.onPayload(sc);
      }
    };

    this.app.onhostcontextchanged = (ctx) => {
      if (ctx.theme) {
        applyDocumentTheme(ctx.theme);
        handlers.onThemeChange?.(ctx.theme === 'light' ? 'light' : 'dark', ctx.styles?.variables as Record<string, string> | undefined);
      }
      if (ctx.styles?.variables) {
        applyHostStyleVariables(ctx.styles.variables);
      }
      if (ctx.locale) {
        handlers.onLocaleDetected?.(detectInitialLocale(ctx.locale));
      }
    };

    await this.app.connect();
    const ctx = this.app.getHostContext();
    if (ctx?.theme) {
      applyDocumentTheme(ctx.theme);
      handlers.onThemeChange?.(ctx.theme === 'light' ? 'light' : 'dark', ctx.styles?.variables as Record<string, string> | undefined);
    }
    if (ctx?.styles?.variables) {
      applyHostStyleVariables(ctx.styles.variables);
    }
    if (ctx?.locale) {
      handlers.onLocaleDetected?.(detectInitialLocale(ctx.locale));
    }
  }

  async getState(seriesDir?: string): Promise<DeskPayload> {
    const res = await this.app.callServerTool({
      name: 'app_get_state',
      arguments: seriesDir ? { seriesDir } : {},
    });
    if ((res as { isError?: boolean }).isError) {
      const msg =
        (res as { content?: Array<{ text?: string }> }).content?.[0]?.text ||
        'Failed to load series state';
      throw new Error(msg);
    }
    const sc = (res as { structuredContent?: DeskPayload })?.structuredContent;
    if (!sc || !('state' in sc)) {
      throw new Error('Server returned an empty Publish Desk payload');
    }
    return sc;
  }

  async getThumbs(seriesDir: string): Promise<Record<string, string>> {
    const res = await this.app.callServerTool({
      name: 'app_get_thumbs',
      arguments: { seriesDir },
    });
    const sc = (res as { structuredContent?: { thumbs?: Record<string, string> } })?.structuredContent;
    return sc?.thumbs ?? {};
  }

  async setStatus(
    seriesDir: string,
    clipId: string,
    status: Partial<PlatformStatusMap>
  ): Promise<SaveStatusResult> {
    const res = await this.app.callServerTool({
      name: 'app_set_status',
      arguments: { seriesDir, clipId, status },
    });
    if ((res as { isError?: boolean }).isError) {
      const msg =
        (res as { content?: Array<{ text?: string }> }).content?.[0]?.text || 'Save error';
      throw new Error(msg);
    }
    const sc = (res as { structuredContent?: SaveStatusResult })?.structuredContent;
    if (!sc || !sc.clip) {
      throw new Error('Unexpected save response');
    }
    return sc;
  }

  async revealFile(
    seriesDir: string,
    clipId: string,
    fullPath: string,
    osPlatform = 'darwin'
  ): Promise<RevealResult> {
    const fallbackCommand =
      osPlatform === 'darwin'
        ? `open -R "${fullPath}"`
        : osPlatform === 'win32'
          ? `explorer /select,"${fullPath}"`
          : fullPath;
    try {
      const res = await this.app.callServerTool({
        name: 'app_reveal_file',
        arguments: { seriesDir, clipId },
      });
      if ((res as { isError?: boolean }).isError) {
        return { ok: false, copyCommand: fallbackCommand };
      }
      return { ok: true };
    } catch {
      return { ok: false, copyCommand: fallbackCommand };
    }
  }
}
