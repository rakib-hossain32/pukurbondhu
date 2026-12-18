/**
 * Android Hardware Elevation Tokens
 * Quiet Luxury principle: surface separation & 1dp hairlines preferred over heavy elevation.
 */
export const Elevation = {
  none: { elevation: 0 },
  subtle: { elevation: 1 },
  card: { elevation: 1 },
  fabSquircle: { elevation: 5 },
  navBar: { elevation: 4 },
  sheet: { elevation: 8 },
} as const;
