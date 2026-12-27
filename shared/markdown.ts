import type { PublishStatus, SeriesState, SyncLocale } from './types.js';

export const STATE_FILENAME = 'publish-state.json';
export const SYNC_START_MARKER = '<!-- publish-desk-sync:start -->';
export const SYNC_END_MARKER = '<!-- publish-desk-sync:end -->';

function formatTimestamp(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return String(isoOrDate);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function statusSymbol(status: PublishStatus, locale: SyncLocale): string {
  if (status === 'done') return '✓';
  if (status === 'scheduled') return locale === 'ru' ? 'отл' : 'sched';
  return '—';
}

function escapeMdCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function buildSyncMarkdownBlock(state: SeriesState, localeOverride?: SyncLocale): string {
  const locale: SyncLocale = localeOverride ?? state.syncLocale ?? 'en';
  const rows = state.clips.map((clip) => {
    const title = escapeMdCell(clip.title.replace(/\u00a0/g, ' '));
    return `| \`${escapeMdCell(clip.id)}\` | ${title} | ${statusSymbol(clip.status.TT, locale)} | ${statusSymbol(clip.status.IG, locale)} | ${statusSymbol(clip.status.YT, locale)} | ${statusSymbol(clip.status.TG, locale)} |`;
  });

  if (locale === 'ru') {
    return [
      SYNC_START_MARKER,
      '## Снимок статусов Publish Desk (автосинк)',
      '',
      `> Обновлено: ${formatTimestamp(state.updatedAt)} · источник: \`${STATE_FILENAME}\``,
      '',
      '| № | Ролик | TT | IG | YT | TG |',
      '| :-: | :--- | :-: | :-: | :-: | :-: |',
      ...rows,
      SYNC_END_MARKER,
    ].join('\n');
  }

  return [
    SYNC_START_MARKER,
    '## Publish Desk Status Snapshot (auto-sync)',
    '',
    `> Updated: ${formatTimestamp(state.updatedAt)} · source: \`${STATE_FILENAME}\``,
    '',
    '| # | Clip | TT | IG | YT | TG |',
    '| :-: | :--- | :-: | :-: | :-: | :-: |',
    ...rows,
    SYNC_END_MARKER,
  ].join('\n');
}

export function mergeSyncMarkdownContent(
  raw: string,
  state: SeriesState,
  localeOverride?: SyncLocale
): string {
  const block = buildSyncMarkdownBlock(state, localeOverride);
  const startIdx = raw.indexOf(SYNC_START_MARKER);
  const endIdx = raw.indexOf(SYNC_END_MARKER);

  if (startIdx >= 0 && endIdx > startIdx) {
    const afterEnd = endIdx + SYNC_END_MARKER.length;
    return raw.slice(0, startIdx) + block + raw.slice(afterEnd);
  }
  const sep = raw.length === 0 ? '' : raw.endsWith('\n') ? '\n' : '\n\n';
  return raw + sep + block + '\n';
}
