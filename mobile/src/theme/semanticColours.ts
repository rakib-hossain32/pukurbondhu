import { Colours } from './colours';

/**
 * Semantic Colour Mapping for Badges, Alerts, Sync Pills & Role Canopies
 * Preserves approved status tints & border contracts verbatim.
 */
export const SemanticColours = {
  positive: Colours.deepTeal,
  positiveSurface: Colours.paleGreen,
  positiveBorder: '#BFE0D3',

  warning: '#9B6A12',
  warningSurface: Colours.warmAccentSoft,
  warningBorder: '#EDD5A4',

  danger: Colours.error,
  dangerSurface: Colours.errorSoft,
  dangerBorder: '#E7C0BD',

  offline: '#4A5953',
  offlineSurface: Colours.surfaceSubtle,
  offlineBorder: '#D4DFD9',

  alertBars: {
    critical: Colours.error,
    warning: Colours.warmAccent,
    routine: Colours.deepTeal,
  },

  canopy: {
    ownerBgStart: Colours.forestText,
    ownerBgEnd: Colours.deepTeal,
    managerBgStart: Colours.forestText,
    managerBgEnd: '#0E584B',
    workerBgStart: Colours.paleGreen,
    workerBgEnd: '#F3F8F5',
    accountantBgStart: Colours.bgMain,
    accountantBgEnd: Colours.softSurface,
    darkTextPrimary: '#FFFFFF',
    darkTextMuted: 'rgba(255, 255, 255, 0.84)',
    darkPillBg: 'rgba(255, 255, 255, 0.16)',
    darkPillBorder: 'rgba(255, 255, 255, 0.24)',
    darkSyncDot: '#8AF0C8',
  },
} as const;
