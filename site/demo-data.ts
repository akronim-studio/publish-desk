import type { ClipEntry, SeriesState } from '../shared/types.js';

interface CoverSpec {
  id: string;
  tag: string;
  headline: string;
  bgStart: string;
  bgEnd: string;
  accent: string;
  pattern: 'grid' | 'bars' | 'rings' | 'waves';
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function patternSvg(kind: CoverSpec['pattern'], accent: string): string {
  switch (kind) {
    case 'grid':
      return `<g opacity="0.16" stroke="${accent}" stroke-width="1">
        <line x1="18" y1="0" x2="18" y2="192"/><line x1="54" y1="0" x2="54" y2="192"/><line x1="90" y1="0" x2="90" y2="192"/>
        <line x1="0" y1="44" x2="108" y2="44"/><line x1="0" y1="96" x2="108" y2="96"/><line x1="0" y1="148" x2="108" y2="148"/>
      </g>`;
    case 'bars':
      return `<g opacity="0.22" fill="${accent}">
        <rect x="14" y="138" width="12" height="36" rx="3"/>
        <rect x="32" y="122" width="12" height="52" rx="3"/>
        <rect x="50" y="146" width="12" height="28" rx="3"/>
        <rect x="68" y="112" width="12" height="62" rx="3"/>
        <rect x="86" y="130" width="10" height="44" rx="3"/>
      </g>`;
    case 'rings':
      return `<g opacity="0.2" fill="none" stroke="${accent}" stroke-width="1.2">
        <circle cx="84" cy="148" r="22"/><circle cx="84" cy="148" r="38"/><circle cx="84" cy="148" r="54"/>
      </g>`;
    case 'waves':
      return `<g opacity="0.22" fill="none" stroke="${accent}" stroke-width="1.5">
        <path d="M-8 142 Q 26 122, 54 142 T 116 142"/>
        <path d="M-8 156 Q 26 136, 54 156 T 116 156"/>
        <path d="M-8 170 Q 26 150, 54 170 T 116 170"/>
      </g>`;
  }
}

export function renderCoverSvgDataUri(spec: CoverSpec): string {
  const words = spec.headline.split(' ');
  const lines: string[] = [];
  let current = '';
  for (const w of words) {
    if ((current + ' ' + w).trim().length <= 13) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  const topLines = lines.slice(0, 3);
  const textEls = topLines
    .map(
      (line, idx) =>
        `<text x="12" y="${78 + idx * 18}" fill="#F4F2EC" font-family="-apple-system,BlinkMacSystemFont,Inter,sans-serif" font-size="13.5" font-weight="700" letter-spacing="-0.2">${escapeXml(line)}</text>`
    )
    .join('');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="108" height="192" viewBox="0 0 108 192">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${spec.bgStart}"/>
        <stop offset="100%" stop-color="${spec.bgEnd}"/>
      </linearGradient>
    </defs>
    <rect width="108" height="192" fill="url(#bg)"/>
    ${patternSvg(spec.pattern, spec.accent)}
    <rect x="12" y="16" width="26" height="16" rx="4" fill="${spec.accent}" fill-opacity="0.22" stroke="${spec.accent}" stroke-width="0.9"/>
    <text x="25" y="27.5" text-anchor="middle" fill="${spec.accent}" font-family="ui-monospace,Menlo,monospace" font-size="9.5" font-weight="700">${escapeXml(spec.id)}</text>
    <text x="12" y="54" fill="${spec.accent}" font-family="ui-monospace,Menlo,monospace" font-size="7.5" font-weight="600" letter-spacing="0.8">${escapeXml(spec.tag.toUpperCase())}</text>
    ${textEls}
    <rect x="12" y="174" width="28" height="3" rx="1.5" fill="${spec.accent}"/>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export interface DemoSeriesBundle {
  state: SeriesState;
  thumbs: Record<string, string>;
  markdownHeader: string;
}

const SERIES_1_COVERS: CoverSpec[] = [
  { id: '01', tag: 'Tokens', headline: 'Why 8px Grids Break', bgStart: '#181d29', bgEnd: '#0f1219', accent: '#d4b26a', pattern: 'grid' },
  { id: '02', tag: 'Color', headline: 'Semantic Dark Mode Tokens', bgStart: '#132422', bgEnd: '#0d1518', accent: '#34d399', pattern: 'rings' },
  { id: '03', tag: 'Type', headline: 'Optical Sizes in 45 Sec', bgStart: '#231c15', bgEnd: '#14110f', accent: '#fbbf24', pattern: 'bars' },
  { id: '04', tag: 'Motion', headline: 'Spring Curves vs Easing', bgStart: '#1b1d2b', bgEnd: '#10121b', accent: '#93c5fd', pattern: 'waves' },
  { id: '05', tag: 'A11y', headline: 'Focus Rings That Fit', bgStart: '#221820', bgEnd: '#131015', accent: '#f4a261', pattern: 'grid' },
  { id: '06', tag: 'Handoff', headline: 'Stop Naming Gray-400', bgStart: '#192228', bgEnd: '#0f1419', accent: '#d4b26a', pattern: 'bars' },
];

export const EXTRA_DEMO_CLIP_SPEC: { clip: ClipEntry; cover: CoverSpec } = {
  clip: {
    id: '07',
    file: 'ds-07-auto-layout-traps_upload.mp4',
    dur: '51s',
    size: '17.8 MB',
    title: 'Three auto-layout traps that ruin responsive cards',
    desc: 'Fixed widths inside flex containers quietly break every 390px viewport.\n\nUse minmax(0, 1fr) and min-width: 0 before touching padding.\n\n#designsystems #uidesign #css #productdesign',
    pin: 'Which responsive bug slows your handoff down the most — truncation, tables, or modal height?',
    status: { TT: 'none', IG: 'none', YT: 'none', TG: 'none' },
  },
  cover: {
    id: '07',
    tag: 'Layout',
    headline: '3 Responsive Card Traps',
    bgStart: '#18242c',
    bgEnd: '#0e141a',
    accent: '#34d399',
    pattern: 'grid',
  },
};

const SERIES_2_COVERS: CoverSpec[] = [
  { id: '01', tag: 'Grind', headline: 'Why Fines Choke Espresso', bgStart: '#241b15', bgEnd: '#130f0d', accent: '#d4b26a', pattern: 'rings' },
  { id: '02', tag: 'Water', headline: 'Magnesium & Sweetness', bgStart: '#142228', bgEnd: '#0d1419', accent: '#67e8f9', pattern: 'waves' },
  { id: '03', tag: 'Roast', headline: 'First Crack in Slow-Mo', bgStart: '#291a16', bgEnd: '#160f0d', accent: '#fbbf24', pattern: 'bars' },
  { id: '04', tag: 'Pour', headline: 'Bloom Ratios Tested', bgStart: '#18231d', bgEnd: '#0e1512', accent: '#34d399', pattern: 'grid' },
];

export function createInitialDemoBundles(): DemoSeriesBundle[] {
  const now = '2026-12-28T09:30:00.000Z';

  const series1: SeriesState = {
    version: 1,
    seriesId: '001-design-systems-60s',
    title: 'Design Systems in 60s',
    seriesDir: '~/videos/001-design-systems-60s',
    baseDir: '~/videos/001-design-systems-60s/out',
    syncMarkdown: 'posting-plan.md',
    syncLocale: 'en',
    updatedAt: now,
    clips: [
      {
        id: '01',
        file: 'ds-01-8px-grid-breaks_upload.mp4',
        dur: '54s',
        size: '18.4 MB',
        title: 'Why strict 8px grids break dense toolbars',
        desc: 'An 8px grid looks clean in a Figma deck and falls apart the moment you design a compact inspector.\n\nKeep 8px for layout rhythm, drop to 4px inside controls and chips.\n\n#designsystems #uidesign #productdesign #ux',
        pin: 'Do you stick to strict 8px spacing or allow 4px inside compact controls?',
        status: { TT: 'done', IG: 'done', YT: 'done', TG: 'done' },
        updatedAt: now,
      },
      {
        id: '02',
        file: 'ds-02-semantic-dark-tokens_upload.mp4',
        dur: '58s',
        size: '21.1 MB',
        title: 'Semantic dark mode tokens in 60 seconds',
        desc: 'Inverting hex values is how you end up with unreadable grey-on-grey cards.\n\nName tokens by role (surface, border-subtle, text-muted) so dark and light stay balanced.\n\n#designsystems #darkmode #css #frontend',
        pin: 'Drop your favorite dark-mode background hex below — pure #000 or warm charcoal?',
        status: { TT: 'scheduled', IG: 'none', YT: 'none', TG: 'done' },
        updatedAt: now,
      },
      {
        id: '03',
        file: 'ds-03-optical-sizes_upload.mp4',
        dur: '46s',
        size: '15.9 MB',
        title: 'Optical typography alignment in 45 seconds',
        desc: 'Mathematically centered play icons always look off to the left.\n\nNudge optical weight by 1–2px and pair tabular numerals on counters.\n\n#typography #uidesign #designcraft #ux',
        pin: 'What tiny optical detail do you always fix before shipping?',
        status: { TT: 'done', IG: 'scheduled', YT: 'none', TG: 'none' },
        updatedAt: now,
      },
      {
        id: '04',
        file: 'ds-04-spring-vs-easing_upload.mp4',
        dur: '61s',
        size: '22.6 MB',
        title: 'When spring physics beat cubic-bezier',
        desc: 'Interruptible gestures need velocity continuity — duration-based easing snaps when users click fast.\n\nSave springs for physical panels, keep 140ms ease for micro-hover states.\n\n#motiondesign #interactiondesign #frontend #ux',
        pin: 'Springs everywhere or CSS transitions for everyday UI states?',
        status: { TT: 'none', IG: 'none', YT: 'none', TG: 'none' },
      },
      {
        id: '05',
        file: 'ds-05-focus-rings_upload.mp4',
        dur: '49s',
        size: '16.2 MB',
        title: 'Keyboard focus rings designers actually keep',
        desc: 'If focus rings look ugly, teams hide them with outline: none.\n\nUse :focus-visible with a 2px offset ring in your primary accent token.\n\n#accessibility #a11y #uidesign #css',
        pin: 'Do you test keyboard tabbing before every UI release?',
        status: { TT: 'done', IG: 'done', YT: 'scheduled', TG: 'done' },
        updatedAt: now,
      },
      {
        id: '06',
        file: 'ds-06-stop-naming-gray-400_upload.mp4',
        dur: '52s',
        size: '19.0 MB',
        title: 'Stop putting gray-400 in component props',
        desc: 'Primitive palette names leak implementation details into every screen.\n\nExpose intent tokens at the component layer so theme switches take one line.\n\n#designsystems #frontend #productdesign #tokens',
        pin: 'How many semantic surface layers do you actually need — 2, 3, or 4?',
        status: { TT: 'none', IG: 'none', YT: 'none', TG: 'scheduled' },
      },
    ],
  };

  const series2: SeriesState = {
    version: 1,
    seriesId: '002-coffee-chemistry',
    title: 'Coffee Chemistry',
    seriesDir: '~/videos/002-coffee-chemistry',
    baseDir: '~/videos/002-coffee-chemistry/out',
    syncMarkdown: 'posting-plan.md',
    syncLocale: 'en',
    updatedAt: now,
    clips: [
      {
        id: '01',
        file: 'cc-01-fines-choke-espresso_upload.mp4',
        dur: '53s',
        size: '17.5 MB',
        title: 'Why microscopic coffee fines choke your shot',
        desc: 'Grinding finer raises extraction right up until fines migrate and trigger channeling.\n\n#coffee #espresso #foodscience #barista',
        pin: 'Flat burrs or conical burrs for light-roast espresso?',
        status: { TT: 'done', IG: 'done', YT: 'done', TG: 'done' },
        updatedAt: now,
      },
      {
        id: '02',
        file: 'cc-02-magnesium-sweetness_upload.mp4',
        dur: '59s',
        size: '20.3 MB',
        title: 'How magnesium changes pour-over sweetness',
        desc: 'Coffee is 98.5% water — magnesium ions bind to fruity aromatic compounds better than calcium.\n\n#pourover #coffee #chemistry #specialtycoffee',
        pin: 'Do you brew with filtered tap water or custom mineral packets?',
        status: { TT: 'done', IG: 'scheduled', YT: 'none', TG: 'none' },
        updatedAt: now,
      },
      {
        id: '03',
        file: 'cc-03-first-crack-slowmo_upload.mp4',
        dur: '44s',
        size: '15.1 MB',
        title: 'What happens inside the bean at first crack',
        desc: 'Steam pressure builds past 196°C until the cellulose wall fractures with an audible pop.\n\n#coffeeroasting #science #slowmotion #barista',
        pin: 'Light, medium, or classic dark roast?',
        status: { TT: 'none', IG: 'none', YT: 'none', TG: 'none' },
      },
      {
        id: '04',
        file: 'cc-04-bloom-ratios_upload.mp4',
        dur: '56s',
        size: '18.9 MB',
        title: 'Testing 2x vs 3x pour-over bloom ratios',
        desc: 'Freshly roasted beans trap CO2 that repels water — a 45-second 3x bloom evens out saturation.\n\n#v60 #pourover #coffee #brewing',
        pin: 'How long do you rest light-roast beans after roast date?',
        status: { TT: 'scheduled', IG: 'none', YT: 'none', TG: 'scheduled' },
      },
    ],
  };

  const thumbs1: Record<string, string> = {};
  for (const spec of SERIES_1_COVERS) {
    thumbs1[spec.id] = renderCoverSvgDataUri(spec);
  }
  const thumbs2: Record<string, string> = {};
  for (const spec of SERIES_2_COVERS) {
    thumbs2[spec.id] = renderCoverSvgDataUri(spec);
  }

  return [
    {
      state: series1,
      thumbs: thumbs1,
      markdownHeader: [
        '# Release Plan — Design Systems in 60s',
        '',
        '- Cadence: Mon / Wed / Fri at 19:00',
        '- Export spec: `1080x1920`, `< 50 MB`, clean `00:00` cover frame',
        '- Human notes above the sync markers are never overwritten by Publish Desk.',
        '',
      ].join('\n'),
    },
    {
      state: series2,
      thumbs: thumbs2,
      markdownHeader: [
        '# Release Plan — Coffee Chemistry',
        '',
        '- Cadence: Tue / Thu at 18:30',
        '- Aspect ratio: `9:16` macro shots + clean captions',
        '',
      ].join('\n'),
    },
  ];
}
