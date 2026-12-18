import React from 'react';
import { StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { Colors, FontFamilies, Typography } from '@/theme';

export type TextVariant = keyof typeof Typography.scale;
export type TextWeight = 'regular' | 'medium' | 'semibold' | 'bold';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  weight?: TextWeight;
  latinOnly?: boolean;
  bengaliOnly?: boolean;
  color?: string;
}

const WEIGHT_MAP: Record<TextWeight, '400' | '500' | '600' | '700'> = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
};

// Matches Bengali block + Danda/Double Danda punctuation; keeps spaces attached sensibly
const BENGALI_SEGMENT_RE = /([\u0964-\u0965\u0980-\u09FF]+(?:\s+[\u0964-\u0965\u0980-\u09FF]+)*)/g;
const HAS_BENGALI_RE = /[\u0964-\u0965\u0980-\u09FF]/;

function splitDualScript(
  content: string,
  bnFont: string,
  enFont: string
): React.ReactNode {
  if (!HAS_BENGALI_RE.test(content)) {
    return content;
  }

  const parts = content.split(BENGALI_SEGMENT_RE);
  if (parts.length <= 1) {
    return content;
  }

  return parts.map((part, index) => {
    if (!part) return null;
    const isBn = HAS_BENGALI_RE.test(part);
    return (
      <Text key={index} style={{ fontFamily: isBn ? bnFont : enFont }}>
        {part}
      </Text>
    );
  });
}

function renderDualScriptNode(
  node: React.ReactNode,
  bnFont: string,
  enFont: string
): React.ReactNode {
  if (typeof node === 'string') {
    return splitDualScript(node, bnFont, enFont);
  }
  if (Array.isArray(node)) {
    return node.map((child, idx) =>
      typeof child === 'string' ? (
        <React.Fragment key={idx}>
          {splitDualScript(child, bnFont, enFont)}
        </React.Fragment>
      ) : (
        child
      )
    );
  }
  return node;
}

export function AppText({
  variant = 'body',
  weight = 'regular',
  latinOnly = false,
  bengaliOnly = false,
  color = Colors.forestText,
  style,
  children,
  ...rest
}: AppTextProps) {
  const scale = Typography.scale[variant];
  const weightKey = WEIGHT_MAP[weight];
  const bnFont = FontFamilies.bengali[weightKey];
  const enFont = FontFamilies.latin[weightKey];

  const baseFont = latinOnly ? enFont : bengaliOnly ? bnFont : enFont;

  const baseStyle: TextStyle = {
    fontFamily: baseFont,
    fontSize: scale.fontSize,
    lineHeight: scale.lineHeight,
    color,
  };

  let renderedChildren = children;
  if (!latinOnly && !bengaliOnly) {
    renderedChildren = renderDualScriptNode(children, bnFont, enFont);
  }

  return (
    <Text
      allowFontScaling
      style={[baseStyle, styles.androidTextFix, style]}
      {...rest}
    >
      {renderedChildren}
    </Text>
  );
}

const styles = StyleSheet.create({
  androidTextFix: {
    includeFontPadding: false,
  },
});
