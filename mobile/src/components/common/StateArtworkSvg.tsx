import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Colors, SemanticColours } from '@/theme';

export type StateArtworkKind =
  | 'pond'
  | 'success'
  | 'warning'
  | 'danger'
  | 'offline'
  | 'ledger';

export interface StateArtworkSvgProps {
  kind?: StateArtworkKind;
  size?: number;
  accessibilityLabel?: string;
}

export function StateArtworkSvg({
  kind = 'pond',
  size = 72,
  accessibilityLabel,
}: StateArtworkSvgProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 72 72"
      fill="none"
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
    >
      {kind === 'pond' && (
        <>
          <Circle cx={36} cy={36} r={34} fill={Colors.paleGreen} />
          <Path
            d="M16 40c5-4.5 11-4.5 16 0s11 4.5 16 0s8-4.5 8-4.5"
            stroke={Colors.deepTeal}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.45}
          />
          <Path
            d="M18 47c4.5-3.8 10-3.8 14.5 0s10 3.8 14.5 0"
            stroke={Colors.deepTeal}
            strokeWidth={2}
            strokeLinecap="round"
            opacity={0.3}
          />
          <Path
            d="M22 44c5.5-5.5 14.5-6.5 22-1.5-7.5 5-16.5 4-22 1.5z"
            fill={Colors.deepTeal}
            opacity={0.14}
            stroke={Colors.deepTeal}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Path
            d="M44 42.5l6-4.5v9l-6-4.5z"
            stroke={Colors.deepTeal}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Circle cx={29} cy={41.8} r={1.6} fill={Colors.warmAccent} />
        </>
      )}

      {kind === 'success' && (
        <>
          <Circle cx={36} cy={36} r={34} fill={Colors.paleGreen} />
          <Circle
            cx={36}
            cy={36}
            r={14}
            fill={Colors.deepTeal}
            opacity={0.12}
            stroke={Colors.deepTeal}
            strokeWidth={2.2}
          />
          <Path
            d="M29.5 36.5l4.5 4.5 9-9.5"
            stroke={Colors.deepTeal}
            strokeWidth={2.4}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      )}

      {kind === 'warning' && (
        <>
          <Circle cx={36} cy={36} r={34} fill={Colors.warmAccentSoft} />
          <Path
            d="M36 22l15 26H21l15-26z"
            fill={Colors.warmAccent}
            opacity={0.16}
            stroke={SemanticColours.warning}
            strokeWidth={2.2}
            strokeLinejoin="round"
          />
          <Path
            d="M36 33v6"
            stroke={SemanticColours.warning}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
          <Circle cx={36} cy={43.5} r={1.4} fill={SemanticColours.warning} />
        </>
      )}

      {kind === 'danger' && (
        <>
          <Circle cx={36} cy={36} r={34} fill={Colors.errorSoft} />
          <Circle
            cx={36}
            cy={36}
            r={14}
            fill={Colors.error}
            opacity={0.14}
            stroke={Colors.error}
            strokeWidth={2.2}
          />
          <Path
            d="M31 31l10 10M41 31L31 41"
            stroke={Colors.error}
            strokeWidth={2.4}
            strokeLinecap="round"
          />
        </>
      )}

      {kind === 'offline' && (
        <>
          <Circle cx={36} cy={36} r={34} fill={Colors.warmAccentSoft} />
          <Path
            d="M24 44h23a7 7 0 0 0 1-13.9A10 10 0 0 0 29 27a8 8 0 0 0-5 17z"
            stroke={SemanticColours.warning}
            strokeWidth={2}
            strokeLinejoin="round"
          />
          <Path
            d="M22 22l28 28"
            stroke={SemanticColours.warning}
            strokeWidth={2}
            strokeLinecap="round"
          />
        </>
      )}

      {kind === 'ledger' && (
        <>
          <Circle cx={36} cy={36} r={34} fill={Colors.paleGreen} />
          <Rect
            x={24}
            y={22}
            width={24}
            height={28}
            rx={4}
            fill={Colors.surfaceWhite}
            stroke={Colors.deepTeal}
            strokeWidth={2}
          />
          <Path
            d="M30 31h12M30 37h12M30 43h7"
            stroke={Colors.deepTeal}
            strokeWidth={2}
            strokeLinecap="round"
          />
          <Circle cx={44} cy={43} r={2} fill={Colors.warmAccent} />
        </>
      )}
    </Svg>
  );
}
