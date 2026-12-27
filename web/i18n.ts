export type Locale = 'en' | 'ru';

export function detectInitialLocale(hostLocale?: string): Locale {
  if (hostLocale && hostLocale.toLowerCase().startsWith('ru')) {
    return 'ru';
  }
  return 'en';
}

export function pluralClips(locale: Locale, n: number): string {
  if (locale === 'en') {
    return n === 1 ? 'clip' : 'clips';
  }
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return 'ролик';
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return 'ролика';
  return 'роликов';
}

export function revealLabel(locale: Locale, osPlatform: string): string {
  if (locale === 'ru') {
    if (osPlatform === 'darwin') return 'Показать в\u00a0Finder';
    if (osPlatform === 'win32') return 'Показать в\u00a0проводнике';
    return 'Открыть папку';
  }
  if (osPlatform === 'darwin') return 'Reveal in Finder';
  if (osPlatform === 'win32') return 'Show in Explorer';
  return 'Open folder';
}

export function revealSuccessLabel(locale: Locale, osPlatform: string): string {
  if (locale === 'ru') {
    if (osPlatform === 'darwin') return 'Открыто в\u00a0Finder ✓';
    if (osPlatform === 'win32') return 'Открыто в\u00a0проводнике ✓';
    return 'Папка открыта ✓';
  }
  if (osPlatform === 'darwin') return 'Revealed in Finder ✓';
  if (osPlatform === 'win32') return 'Shown in Explorer ✓';
  return 'Folder opened ✓';
}

export interface DeskStrings {
  appTitle: string;
  loading: string;
  selectSeriesAria: string;
  filterPlatformAria: string;
  clipListAria: string;
  platformChipsAria: string;
  filterAll: string;
  unpostedOnly: string;
  unpostedOnlyActive: string;
  prev: string;
  next: string;
  allClipsBtn: (count: number) => string;
  backToClipBtn: (id: string) => string;
  progressClosed: (done: number, total: number) => string;
  progressPlatform: (done: number, total: number, key: string) => string;
  statusDone: (platformName: string) => string;
  statusScheduled: (platformName: string) => string;
  statusNone: (platformName: string) => string;
  chipScheduledSuffix: string;
  chipClickHint: string;
  markAllDone: string;
  resetAll: string;
  step1Label: string;
  step2Label: string;
  step3Label: string;
  copyPath: string;
  copyDesc: string;
  copyPin: string;
  copied: string;
  commandCopied: string;
  saving: string;
  savedOk: string;
  savedIdle: string;
  savedIdleDemo: string;
  saveErrorPrefix: string;
  loadErrorFallback: string;
  emptyStateFallback: string;
  connectionErrorFallback: string;
  clipCoverAlt: (id: string) => string;
  clipNumPrefix: string;
  emptyTitle: string;
  emptyBody: string;
  emptyPromptLabel: string;
  emptyPromptText: string;
  copyStarterPrompt: string;
  refreshBtn: string;
  emptyHint: string;
}

const EN: DeskStrings = {
  appTitle: 'Publish Desk',
  loading: 'Loading Publish Desk…',
  selectSeriesAria: 'Select video series',
  filterPlatformAria: 'Filter by platform',
  clipListAria: 'Clip list',
  platformChipsAria: 'Platform publish statuses',
  filterAll: 'All',
  unpostedOnly: 'Unposted only',
  unpostedOnlyActive: 'Unposted only ✓',
  prev: 'Prev',
  next: 'Next',
  allClipsBtn: (count) => `All clips (${count})`,
  backToClipBtn: (id) => `Back to #${id}`,
  progressClosed: (done, total) => `${done} of ${total} closed`,
  progressPlatform: (done, total, key) => `${done} of ${total} on ${key}`,
  statusDone: (name) => `${name}: published`,
  statusScheduled: (name) => `${name}: scheduled`,
  statusNone: (name) => `${name}: not scheduled`,
  chipScheduledSuffix: ' · sched',
  chipClickHint: 'click to cycle status',
  markAllDone: 'All ✓',
  resetAll: 'Reset',
  step1Label: 'Step 1 · Video file',
  step2Label: 'Step 2 · Caption',
  step3Label: 'Step 3 · Pinned comment',
  copyPath: 'Copy path',
  copyDesc: 'Copy caption',
  copyPin: 'Copy pinned',
  copied: 'Copied ✓',
  commandCopied: 'Command copied',
  saving: 'Saving…',
  savedOk: 'Saved ✓',
  savedIdle: 'Synced to publish-state.json',
  savedIdleDemo: 'Interactive demo · changes saved locally in browser',
  saveErrorPrefix: 'Error: ',
  loadErrorFallback: 'Failed to load series state',
  emptyStateFallback: 'Server returned an empty Publish Desk payload',
  connectionErrorFallback: 'Could not connect to Publish Desk server',
  clipCoverAlt: (id) => `Cover frame for clip ${id}`,
  clipNumPrefix: '#',
  emptyTitle: 'No video series connected yet',
  emptyBody:
    'Ask your AI agent to register a series folder with upsert_series, or point PUBLISH_DESK_DISCOVER_ROOT to your videos directory.',
  emptyPromptLabel: 'Starter prompt for your AI agent',
  emptyPromptText:
    'Connect my ./videos/001-launch folder to Publish Desk using upsert_series and sync status snapshots to posting-plan.md.',
  copyStarterPrompt: 'Copy prompt',
  refreshBtn: 'Refresh',
  emptyHint: 'Publish Desk stores state locally in publish-state.json and never auto-publishes.',
};

const RU: DeskStrings = {
  appTitle: 'Пульт публикации',
  loading: 'Загрузка пульта публикации…',
  selectSeriesAria: 'Выбрать серию',
  filterPlatformAria: 'Фильтр по\u00a0площадке',
  clipListAria: 'Список роликов',
  platformChipsAria: 'Статусы площадок',
  filterAll: 'Все',
  unpostedOnly: 'Только невыложенные',
  unpostedOnlyActive: 'Только невыложенные ✓',
  prev: 'Пред',
  next: 'След',
  allClipsBtn: (count) => `Все ролики (${count})`,
  backToClipBtn: (id) => `К\u00a0ролику №${id}`,
  progressClosed: (done, total) => `${done} из\u00a0${total} закрыто`,
  progressPlatform: (done, total, key) => `${done} из\u00a0${total} в\u00a0${key}`,
  statusDone: (name) => `${name}: опубликовано`,
  statusScheduled: (name) => `${name}: в\u00a0отложке`,
  statusNone: (name) => `${name}: не\u00a0запланировано`,
  chipScheduledSuffix: ' · отл',
  chipClickHint: 'клик переключает статус',
  markAllDone: 'Все ✓',
  resetAll: 'Сбросить',
  step1Label: 'Шаг 1 · Видеофайл',
  step2Label: 'Шаг 2 · Описание',
  step3Label: 'Шаг 3 · Закреплённый комментарий',
  copyPath: 'Копировать путь',
  copyDesc: 'Копировать описание',
  copyPin: 'Копировать закреп',
  copied: 'Скопировано ✓',
  commandCopied: 'Команда скопирована',
  saving: 'Сохранение…',
  savedOk: 'Сохранено ✓',
  savedIdle: 'Сохранено в\u00a0publish-state.json',
  savedIdleDemo: 'Интерактивное демо · статусы сохраняются в\u00a0браузере',
  saveErrorPrefix: 'Ошибка: ',
  loadErrorFallback: 'Не\u00a0удалось загрузить состояние серии',
  emptyStateFallback: 'Сервер вернул пустое состояние Publish Desk',
  connectionErrorFallback: 'Нет связи с\u00a0сервером Publish Desk',
  clipCoverAlt: (id) => `Кадр ролика ${id}`,
  clipNumPrefix: '№',
  emptyTitle: 'Серии ещё не\u00a0подключены',
  emptyBody:
    'Попросите AI-агента подключить папку с\u00a0роликами через upsert_series или укажите путь в\u00a0PUBLISH_DESK_DISCOVER_ROOT.',
  emptyPromptLabel: 'Готовый промпт для AI-агента',
  emptyPromptText:
    'Подключи папку ./videos/001-launch в Publish Desk через upsert_series и настрой автосинк статусов в posting-plan.md.',
  copyStarterPrompt: 'Копировать промпт',
  refreshBtn: 'Обновить',
  emptyHint: 'Publish Desk хранит статусы локально в\u00a0publish-state.json и\u00a0никогда не\u00a0публикует без вашего подтверждения.',
};

export function getStrings(locale: Locale): DeskStrings {
  return locale === 'ru' ? RU : EN;
}
