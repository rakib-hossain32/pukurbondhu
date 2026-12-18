import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { Colors, IconSizes } from '@/theme';

export type AppIconName =
  | 'home'
  | 'pond'
  | 'plus'
  | 'report'
  | 'profile'
  | 'bell'
  | 'sync'
  | 'chevronRight'
  | 'chevronLeft'
  | 'chevronDown'
  | 'feed'
  | 'droplet'
  | 'wallet'
  | 'fish'
  | 'alert'
  | 'check'
  | 'users'
  | 'camera'
  | 'scale'
  | 'lock'
  | 'cloudOff'
  | 'settings'
  | 'calendar'
  | 'table'
  | 'edit'
  | 'trash'
  | 'shield'
  | 'search'
  | 'phone'
  | 'download'
  | 'sparkles'
  | 'quickRecord'
  | 'archive'
  | 'exportDoc';

export interface AppIconProps {
  name: AppIconName;
  size?: number;
  color?: string;
  strokeWidth?: number;
  accessibilityLabel?: string;
}

function renderIconShape(name: AppIconName, color: string, strokeWidth: number) {
  const strokeProps = {
    stroke: color,
    strokeWidth,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    fill: 'none',
  };

  switch (name) {
    case 'home':
      return (
        <Path
          d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z"
          {...strokeProps}
        />
      );
    case 'pond':
      return (
        <>
          <Path d="M3 13c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0" {...strokeProps} />
          <Path d="M3 17.5c2.5-2.5 5.5-2.5 8 0s5.5 2.5 8 0" {...strokeProps} />
          <Path
            d="M12 4.5c4.2 0 7.5 2.1 8.5 4.8-3 1.4-6.2 1.2-8.5-.4-2.3 1.6-5.5 1.8-8.5.4C4.5 6.6 7.8 4.5 12 4.5z"
            {...strokeProps}
          />
        </>
      );
    case 'plus':
      return <Path d="M12 5v14M5 12h14" {...strokeProps} />;
    case 'report':
      return (
        <>
          <Path d="M4 19h16" {...strokeProps} />
          <Rect x={6} y={11} width={3} height={5} rx={1} {...strokeProps} />
          <Rect x={11} y={7} width={3} height={9} rx={1} {...strokeProps} />
          <Rect x={16} y={4} width={3} height={12} rx={1} {...strokeProps} />
        </>
      );
    case 'profile':
      return (
        <>
          <Circle cx={12} cy={8.5} r={3.5} {...strokeProps} />
          <Path
            d="M5 19.5c1.5-3.2 4.2-4.5 7-4.5s5.5 1.3 7 4.5"
            {...strokeProps}
          />
        </>
      );
    case 'bell':
      return (
        <>
          <Path d="M6 16v-5a6 6 0 1 1 12 0v5l1.5 2H4.5L6 16z" {...strokeProps} />
          <Path d="M10 19a2 2 0 0 0 4 0" {...strokeProps} />
        </>
      );
    case 'sync':
      return (
        <>
          <Path d="M4 11a8 8 0 0 1 13.7-5.6L20 7.5" {...strokeProps} />
          <Path d="M20 4v3.5h-3.5" {...strokeProps} />
          <Path d="M20 13a8 8 0 0 1-13.7 5.6L4 16.5" {...strokeProps} />
          <Path d="M4 20v-3.5h3.5" {...strokeProps} />
        </>
      );
    case 'chevronRight':
      return <Path d="M9 6l6 6-6 6" {...strokeProps} />;
    case 'chevronLeft':
      return <Path d="M15 6l-6 6 6 6" {...strokeProps} />;
    case 'chevronDown':
      return <Path d="M6 9l6 6 6-6" {...strokeProps} />;
    case 'feed':
      return (
        <>
          <Path
            d="M7 4h10l1.5 5.5A6.5 6.5 0 0 1 12 16a6.5 6.5 0 0 1-6.5-6.5L7 4z"
            {...strokeProps}
          />
          <Path d="M9 20h6M12 16v4" {...strokeProps} />
        </>
      );
    case 'droplet':
      return (
        <Path
          d="M12 3.5S6 10.5 6 14.5a6 6 0 0 0 12 0c0-4-6-11-6-11z"
          {...strokeProps}
        />
      );
    case 'wallet':
      return (
        <>
          <Rect x={3} y={6} width={18} height={13} rx={2.5} {...strokeProps} />
          <Path d="M16 12.5h5" {...strokeProps} />
          <Circle cx={16.5} cy={12.5} r={1} {...strokeProps} />
        </>
      );
    case 'fish':
      return (
        <>
          <Path
            d="M4 12c3.5-4.5 9.5-5 14-1.5-4.5 3.5-10.5 3-14 1.5z"
            {...strokeProps}
          />
          <Path d="M18 10.5l3-2.5v5l-3-2.5z" {...strokeProps} />
          <Circle cx={8} cy={11.5} r={0.8} {...strokeProps} />
        </>
      );
    case 'alert':
      return (
        <>
          <Path d="M12 4L3.5 19h17L12 4z" {...strokeProps} />
          <Path d="M12 10v4" {...strokeProps} />
          <Circle cx={12} cy={16.5} r={0.8} {...strokeProps} />
        </>
      );
    case 'check':
      return <Path d="M5 12.5l4.5 4.5L19 7" {...strokeProps} />;
    case 'users':
      return (
        <>
          <Circle cx={9} cy={8.5} r={3} {...strokeProps} />
          <Path d="M3.5 19c1-2.8 3-4 5.5-4s4.5 1.2 5.5 4" {...strokeProps} />
          <Circle cx={17} cy={9.5} r={2.2} {...strokeProps} />
          <Path d="M16.5 15.2c1.8.3 3.2 1.4 4 3.3" {...strokeProps} />
        </>
      );
    case 'camera':
      return (
        <>
          <Path d="M4 8h3l1.5-2h7L17 8h3v11H4V8z" {...strokeProps} />
          <Circle cx={12} cy={13.5} r={3} {...strokeProps} />
        </>
      );
    case 'scale':
      return (
        <Path
          d="M12 4v16M5 8h14M6 8l-2.5 5h5L6 8zM18 8l-2.5 5h5L18 8z"
          {...strokeProps}
        />
      );
    case 'lock':
      return (
        <>
          <Rect x={5} y={10.5} width={14} height={9.5} rx={2} {...strokeProps} />
          <Path d="M8 10.5V7.5a4 4 0 1 1 8 0v3" {...strokeProps} />
        </>
      );
    case 'cloudOff':
      return (
        <>
          <Path d="M3 3l18 18" {...strokeProps} />
          <Path d="M9.5 6.5A5.5 5.5 0 0 1 19 10.5a3.5 3.5 0 0 1 1.5 6.4" {...strokeProps} />
          <Path d="M6.5 9A4.5 4.5 0 0 0 7 18h9" {...strokeProps} />
        </>
      );
    case 'settings':
      return (
        <>
          <Circle cx={12} cy={12} r={3} {...strokeProps} />
          <Path
            d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.01A1.65 1.65 0 0 0 10 3.09V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h.01a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.01a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"
            {...strokeProps}
          />
        </>
      );
    case 'calendar':
      return (
        <>
          <Rect x={4} y={5} width={16} height={15} rx={2} {...strokeProps} />
          <Path d="M8 3v4M16 3v4M4 10h16" {...strokeProps} />
        </>
      );
    case 'table':
      return (
        <>
          <Rect x={3} y={5} width={18} height={14} rx={2} {...strokeProps} />
          <Path d="M3 10h18M9 10v9" {...strokeProps} />
        </>
      );
    case 'edit':
      return (
        <>
          <Path d="M12 20h9" {...strokeProps} />
          <Path
            d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"
            {...strokeProps}
          />
        </>
      );
    case 'trash':
      return (
        <Path
          d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"
          {...strokeProps}
        />
      );
    case 'shield':
      return (
        <Path
          d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6l7-3z"
          {...strokeProps}
        />
      );
    case 'search':
      return (
        <>
          <Circle cx={11} cy={11} r={6.5} {...strokeProps} />
          <Path d="M16 16l4 4" {...strokeProps} />
        </>
      );
    case 'phone':
      return (
        <Path
          d="M6.5 4h3l1.5 4-2 1.5a11 11 0 0 0 5.5 5.5L16 13l4 1.5v3a2 2 0 0 1-2.2 2A15.5 15.5 0 0 1 4.5 6.2 2 2 0 0 1 6.5 4z"
          {...strokeProps}
        />
      );
    case 'download':
      return <Path d="M12 4v11M7 11l5 5 5-5M4 19h16" {...strokeProps} />;
    case 'sparkles':
      return (
        <Path
          d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z"
          {...strokeProps}
        />
      );
    case 'quickRecord':
      return (
        <>
          <Path
            d="M4.5 18.2c2.3-1.4 4.7-1.4 7 0s4.7 1.4 7 0"
            {...strokeProps}
          />
          <Path
            d="M15.8 4.2l3.5 3.5-8.2 8.2-4.2.7.7-4.2 8.2-8.2z"
            {...strokeProps}
          />
          <Path d="M13.7 6.3l3.5 3.5" {...strokeProps} />
          <Circle cx={6.2} cy={7.2} r={1.7} fill={Colors.warmAccent} stroke="none" />
        </>
      );
    case 'archive':
      return (
        <>
          <Rect x={3} y={4} width={18} height={4} rx={1.5} {...strokeProps} />
          <Path d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8" {...strokeProps} />
          <Path d="M10 12h4" {...strokeProps} />
        </>
      );
    case 'exportDoc':
      return (
        <>
          <Path
            d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5z"
            {...strokeProps}
          />
          <Path d="M14 3v5h5" {...strokeProps} />
          <Path d="M12 18v-6M9.5 14.5L12 12l2.5 2.5" {...strokeProps} />
        </>
      );
    default:
      return (
        <Path
          d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1h-5.5v-6h-5v6H4a1 1 0 0 1-1-1v-9.5z"
          {...strokeProps}
        />
      );
  }
}

export function AppIcon({
  name,
  size = IconSizes.md,
  color = Colors.deepTeal,
  strokeWidth = 1.75,
  accessibilityLabel,
}: AppIconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      accessible={Boolean(accessibilityLabel)}
      accessibilityLabel={accessibilityLabel}
    >
      {renderIconShape(name, color, strokeWidth)}
    </Svg>
  );
}

export interface BrandLogoProps {
  size?: number;
  variant?: 'teal' | 'white';
  accessibilityLabel?: string;
}

export function BrandLogo({
  size = 34,
  variant = 'teal',
  accessibilityLabel = 'PukurBondhu Brand Mark',
}: BrandLogoProps) {
  const stroke = variant === 'white' ? Colors.surfaceWhite : Colors.deepTeal;
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      accessible
      accessibilityLabel={accessibilityLabel}
    >
      <Rect
        x={2}
        y={2}
        width={36}
        height={36}
        rx={11}
        stroke={stroke}
        strokeWidth={1.8}
        opacity={0.28}
      />
      <Path
        d="M9 26.5C12.2 28.8 16 29.8 20 29.8C24 29.8 27.8 28.8 31 26.5"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Path
        d="M11 19.5C14.5 14.5 22.5 13.5 28.5 18.5C25.5 22.8 17.5 24 11 19.5Z"
        stroke={stroke}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Path
        d="M28.5 18.5L32.5 15.2V21.8L28.5 18.5Z"
        stroke={stroke}
        strokeWidth={2}
        strokeLinejoin="round"
      />
      <Circle cx={15.5} cy={18.3} r={1.4} fill={Colors.warmAccent} />
    </Svg>
  );
}
