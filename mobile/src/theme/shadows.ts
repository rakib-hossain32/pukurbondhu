/**
 * Subtle Forest/Teal Tinted Shadow Presets
 * Mirrors tokens/theme.ts & prototype/styles.css restrained shadows.
 */
export const Shadows = {
  none: {
    elevation: 0,
  },
  subtle: {
    elevation: 1,
    shadowColor: '#0B6657',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
  },
  navBar: {
    elevation: 4,
    shadowColor: '#174A3E',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
  },
  quickRecordSquircle: {
    elevation: 6,
    shadowColor: '#0B6657',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
  },
  sheet: {
    elevation: 8,
    shadowColor: '#174A3E',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
  },
} as const;
