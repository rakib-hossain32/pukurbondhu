/**
 * PukurBondhu Vector Iconography & Brand Mark
 * Consistent 1.75px stroke, rounded caps/joins, zero emojis.
 */

export function brandLogoSvg(size = 34, variant = 'teal') {
  const stroke = variant === 'white' ? '#FFFFFF' : '#0B6657';
  const accent = '#D99C2B';
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 40 40" fill="none" aria-hidden="true">
      <rect x="2" y="2" width="36" height="36" rx="11" stroke="${stroke}" stroke-width="1.8" opacity="0.28"/>
      <!-- Water ripple arc -->
      <path d="M9 26.5C12.2 28.8 16 29.8 20 29.8C24 29.8 27.8 28.8 31 26.5" stroke="${stroke}" stroke-width="2" stroke-linecap="round"/>
      <!-- Continuous stylized Rui/Pangas form -->
      <path d="M11 19.5C14.5 14.5 22.5 13.5 28.5 18.5C25.5 22.8 17.5 24 11 19.5Z" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
      <path d="M28.5 18.5L32.5 15.2V21.8L28.5 18.5Z" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
      <circle cx="15.5" cy="18.3" r="1.4" fill="${accent}"/>
    </svg>
  `;
}

const PATHS = {
  home: `<path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z"/>`,
  pond: `<path d="M3 13c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0"/><path d="M3 17.5c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0"/><path d="M12 4.5c4.2 0 7.5 2.1 8.5 4.8-3 1.4-6.2 1.2-8.5-.4-2.3 1.6-5.5 1.8-8.5.4C4.5 6.6 7.8 4.5 12 4.5z"/>`,
  plus: `<path d="M12 5v14M5 12h14"/>`,
  report: `<path d="M4 19h16"/><rect x="6" y="11" width="3" height="5" rx="1"/><rect x="11" y="7" width="3" height="9" rx="1"/><rect x="16" y="4" width="3" height="12" rx="1"/>`,
  profile: `<circle cx="12" cy="8.5" r="3.5"/><path d="M5 19.5c1.5-3.2 4.2-4.5 7-4.5s5.5 1.3 7 4.5"/>`,
  bell: `<path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2H4.5L6 16z"/><path d="M10 19a2 2 0 0 0 4 0"/>`,
  sync: `<path d="M4 11a8 8 0 0 1 13.7-5.6L20 7.5"/><path d="M20 4v3.5h-3.5"/><path d="M20 13a8 8 0 0 1-13.7 5.6L4 16.5"/><path d="M4 20v-3.5h3.5"/>`,
  chevronRight: `<path d="M9 6l6 6-6 6"/>`,
  chevronLeft: `<path d="M15 6l-6 6 6 6"/>`,
  chevronDown: `<path d="M6 9l6 6 6-6"/>`,
  feed: `<path d="M7 4h10l1.5 5.5A6.5 6.5 0 0 1 12 16a6.5 6.5 0 0 1-6.5-6.5L7 4z"/><path d="M9 20h6M12 16v4"/>`,
  droplet: `<path d="M12 3.5S6 10.5 6 14.5a6 6 0 0 0 12 0c0-4-6-11-6-11z"/>`,
  wallet: `<rect x="3" y="6" width="18" height="13" rx="2.5"/><path d="M16 12.5h5"/><circle cx="16.5" cy="12.5" r="1"/>`,
  fish: `<path d="M4 12c3.5-4.5 9.5-5 14-1.5-4.5 3.5-10.5 3-14 1.5z"/><path d="M18 10.5l3-2.5v5l-3-2.5z"/><circle cx="8" cy="11.5" r="0.8"/>`,
  alert: `<path d="M12 4L3.5 19h17L12 4z"/><path d="M12 10v4"/><circle cx="12" cy="16.5" r="0.8"/>`,
  check: `<path d="M5 12.5l4.5 4.5L19 7"/>`,
  users: `<circle cx="9" cy="8.5" r="3"/><path d="M3.5 19c1-2.8 3-4 5.5-4s4.5 1.2 5.5 4"/><circle cx="17" cy="9.5" r="2.2"/><path d="M16.5 15.2c1.8.3 3.2 1.4 4 3.3"/>`,
  camera: `<path d="M4 8h3l1.5-2h7L17 8h3v11H4V8z"/><circle cx="12" cy="13.5" r="3"/>`,
  scale: `<path d="M12 4v16M5 8h14M6 8l-2.5 5h5L6 8zM18 8l-2.5 5h5L18 8z"/>`,
  lock: `<rect x="5" y="10.5" width="14" height="9.5" rx="2"/><path d="M8 10.5V7.5a4 4 0 1 1 8 0v3"/>`,
  cloudOff: `<path d="M3 3l18 18"/><path d="M9.5 6.5A5.5 5.5 0 0 1 19 10.5a3.5 3.5 0 0 1 1.5 6.4"/><path d="M6.5 9A4.5 4.5 0 0 0 7 18h9"/>`,
  settings: `<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>`,
  calendar: `<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/>`,
  table: `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M9 10v9"/>`,
  edit: `<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/>`,
  trash: `<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/>`,
  shield: `<path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"/>`,
  search: `<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>`,
  phone: `<path d="M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5L16 13l4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z"/>`,
  download: `<path d="M12 4v11M7 11l5 5 5-5M4 19h16"/>`,
  sparkles: `<path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z"/>`,
  quickRecord: `<path d="M4.5 18.2c2.3-1.4 4.7-1.4 7 0s4.7 1.4 7 0"/><path d="M15.8 4.2l3.5 3.5-8.2 8.2-4.2.7.7-4.2 8.2-8.2z"/><path d="M13.7 6.3l3.5 3.5"/><circle cx="6.2" cy="7.2" r="1.7" fill="#D99C2B" stroke="none"/>`,
  archive: `<rect x="3" y="4" width="18" height="4" rx="1.5"/><path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>`,
  exportDoc: `<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"/><path d="M14 3v5h5"/><path d="M12 18v-6M9.5 14.5L12 12l2.5 2.5"/>`,
};

export function icon(name, size = 20, cls = '') {
  const path = PATHS[name] || PATHS.home;
  return `<svg class="pb-svg ${cls}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

/**
 * Custom Pond-Ripple Botanical & Aquaculture Line Artwork
 * Used sparingly for Onboarding, Empty States, Offline/Sync, and Confirmation states.
 */
export function stateArtworkSvg(kind = 'pond', size = 84) {
  const accent = kind === 'danger' ? '#A33D36' : kind === 'warning' ? '#D99C2B' : '#0B6657';
  const ring = kind === 'danger' ? '#E7C0BD' : kind === 'warning' ? '#EDD5A4' : '#BFE0D3';
  const motifMap = {
    pond: `<path d="M22 44c5.5-5.5 14.5-6.5 22-1.5-7.5 5-16.5 4-22 1.5z" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/><path d="M44 42.5l6-4.5v9l-6-4.5z" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/><circle cx="29" cy="41.8" r="1.6" fill="#D99C2B"/>`,
    success: `<circle cx="36" cy="36" r="14" stroke="${accent}" stroke-width="2"/><path d="M29.5 36.5l4.5 4.5 9-9.5" stroke="${accent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`,
    warning: `<path d="M36 22l15 26H21l15-26z" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/><path d="M36 33v6" stroke="${accent}" stroke-width="2" stroke-linecap="round"/><circle cx="36" cy="43.5" r="1.4" fill="${accent}"/>`,
    danger: `<circle cx="36" cy="36" r="14" stroke="${accent}" stroke-width="2"/><path d="M31 31l10 10M41 31L31 41" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`,
    offline: `<path d="M24 44h23a7 7 0 0 0 1-13.9A10 10 0 0 0 29 27a8 8 0 0 0-5 17z" stroke="${accent}" stroke-width="2" stroke-linejoin="round"/><path d="M22 22l28 28" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`,
    ledger: `<rect x="24" y="22" width="24" height="28" rx="4" stroke="${accent}" stroke-width="2"/><path d="M30 31h12M30 37h12M30 43h7" stroke="${accent}" stroke-width="2" stroke-linecap="round"/><circle cx="44" cy="43" r="2" fill="#D99C2B"/>`,
  };
  const motif = motifMap[kind] || motifMap.pond;
  return `
    <svg width="${size}" height="${size}" viewBox="0 0 72 72" fill="none" aria-hidden="true">
      <circle cx="36" cy="36" r="32" stroke="${ring}" stroke-width="1.25" stroke-dasharray="3 3"/>
      <circle cx="36" cy="36" r="24" stroke="${ring}" stroke-width="1.25"/>
      <path d="M18 55c5.5 2.8 11.5 4.2 18 4.2s12.5-1.4 18-4.2" stroke="${ring}" stroke-width="1.5" stroke-linecap="round"/>
      ${motif}
    </svg>
  `;
}
