/**
 * Exact Measured Android Frame & Component Dimension Tokens
 * Grounded in VISUAL_FIDELITY_SPECIFICATION.md & dom-metrics.json.
 */
export const ComponentSizes = {
  breakpoints: {
    compactWidth: 360,
    compactHeight: 800,
    primaryWidth: 393,
    primaryHeight: 852,
    largeWidth: 412,
    largeHeight: 915,
  },
  touchMin: 48,
  buttonPrimaryHeight: 52,
  buttonSecondaryHeight: 50,
  buttonCompactHeight: 44,
  iconButtonSize: 44,
  inputHeight: 52,
  chipHeight: 38,
  toggleWidth: 48,
  toggleHeight: 28,
  topBarMinHeight: 65,
  bottomNavHeight: 68,
  gestureBarInset: 18,
  bottomScrollClearance: 92,
  squircleSize: 50,
  squircleSizeCompact: 46,
  doRingSize: 44,
  managerDialSize: 46,
  habitatCardWidth: 178,
  habitatCardWidthCompact: 168,
  heroCanopyHeight: {
    owner: 183,
    ownerCompact: 169,
    manager: 183,
    managerCompact: 169,
    worker: 165,
    workerCompact: 153,
    accountant: 172,
    accountantCompact: 158,
  },
} as const;
