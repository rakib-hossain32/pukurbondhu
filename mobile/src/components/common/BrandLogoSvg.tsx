import React from 'react';
import Svg, { Rect, Path, Circle } from 'react-native-svg';
import { Colors } from '@/theme';

export function BrandLogoSvg({ size = 56 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Rect width={64} height={64} rx={18} fill={Colors.deepTeal} />
      <Path
        d="M14 40c5-3.2 10-3.2 15 0s10 3.2 15 0c2-1.3 4-2 6-2"
        stroke="#FFFFFF"
        strokeWidth={2.5}
        strokeLinecap="round"
        opacity={0.7}
      />
      <Path
        d="M16 28c6.5-7 17.5-7.5 26-2-6.5 5-17.5 4.5-26 2z"
        fill="#FFFFFF"
        stroke="#FFFFFF"
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      <Path d="M42 26l6.5-4.5v9L42 26z" fill="#FFFFFF" />
      <Circle cx={22} cy={25} r={1.8} fill={Colors.warmAccent} />
    </Svg>
  );
}
