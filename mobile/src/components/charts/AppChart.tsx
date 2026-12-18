import React, { useState } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { G, Line, Rect, Text as SvgText } from 'react-native-svg';
import { Colours, FontFamilies, Radii, Spacing } from '@/theme';
import { useSessionStore } from '@/services/session-store';
import { AppHeading, AppText } from '@/components/typography';
import { FilterChip } from '@/components/common/FilterChip';

export interface AppChartBarDatum {
  label: string;
  v1: number;
  v2?: number;
}

export interface AppChartLegendItem {
  label: string;
  color: string;
}

export interface AppChartTableRow {
  label: string;
  c1: string;
  c2?: string;
}

export interface AppChartProps {
  title: string;
  period: string;
  unit: string;
  bars: readonly AppChartBarDatum[];
  legend?: readonly AppChartLegendItem[];
  tableRows?: readonly AppChartTableRow[];
  insight?: string;
  initialShowTable?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export function AppChart({
  title,
  period,
  unit,
  bars,
  legend = [],
  tableRows = [],
  insight,
  initialShowTable = false,
  style,
  testID,
}: AppChartProps) {
  const locale = useSessionStore((s) => s.locale);
  const [showTable, setShowTable] = useState(initialShowTable);

  const svgW = 320;
  const svgH = 148;
  const maxVal = Math.max(
    ...bars.map((b) => Math.max(b.v1 || 0, b.v2 || 0)),
    1
  );
  const barGroupW = svgW / Math.max(bars.length, 1);

  return (
    <View testID={testID} style={[styles.card, style]}>
      <View style={styles.header}>
        <View style={styles.headerText}>
          <AppHeading level="h3">{title}</AppHeading>
          <AppText variant="micro" color={Colours.textSecondary}>
            {period} · {locale === 'en' ? 'Unit:' : 'একক:'} {unit}
          </AppText>
        </View>
        <FilterChip
          label={
            showTable
              ? locale === 'en'
                ? 'Chart'
                : 'চার্ট দেখুন'
              : locale === 'en'
              ? 'Table'
              : 'তালিকা'
          }
          icon="table"
          selected={showTable}
          onPress={() => setShowTable((prev) => !prev)}
        />
      </View>

      {legend.length > 0 ? (
        <View style={styles.legendRow}>
          {legend.map((item) => (
            <View key={item.label} style={styles.legendItem}>
              <View style={[styles.legendDot, { backgroundColor: item.color }]} />
              <AppText variant="micro" color={Colours.textSecondary}>
                {item.label}
              </AppText>
            </View>
          ))}
        </View>
      ) : null}

      {showTable ? (
        <View style={styles.tableWrap}>
          <View style={styles.tableHeader}>
            <AppText
              variant="micro"
              weight="semibold"
              color={Colours.textSecondary}
              style={styles.colPeriod}
            >
              {locale === 'en' ? 'Period / Item' : 'সময় / খাত'}
            </AppText>
            <AppText
              variant="micro"
              weight="semibold"
              color={Colours.textSecondary}
              style={styles.colVal}
            >
              {legend[0]?.label ?? (locale === 'en' ? 'Value' : 'মান')}
            </AppText>
            {legend[1] ? (
              <AppText
                variant="micro"
                weight="semibold"
                color={Colours.textSecondary}
                style={styles.colVal}
              >
                {legend[1].label}
              </AppText>
            ) : null}
          </View>
          {tableRows.map((row) => (
            <View key={row.label} style={styles.tableRow}>
              <AppText variant="caption" style={styles.colPeriod}>
                {row.label}
              </AppText>
              <AppText variant="caption" weight="semibold" style={styles.colVal}>
                {row.c1}
              </AppText>
              {legend[1] ? (
                <AppText variant="caption" weight="semibold" style={styles.colVal}>
                  {row.c2 ?? '—'}
                </AppText>
              ) : null}
            </View>
          ))}
        </View>
      ) : (
        <Svg
          viewBox={`0 0 ${svgW} ${svgH}`}
          width="100%"
          height={svgH}
          accessible
          accessibilityLabel={title}
        >
          <Line
            x1={4}
            y1={20}
            x2={svgW - 4}
            y2={20}
            stroke={Colours.surfaceSubtle}
            strokeDasharray="3 3"
          />
          <Line
            x1={4}
            y1={68}
            x2={svgW - 4}
            y2={68}
            stroke={Colours.surfaceSubtle}
            strokeDasharray="3 3"
          />
          <Line
            x1={4}
            y1={116}
            x2={svgW - 4}
            y2={116}
            stroke={Colours.border}
          />
          {bars.map((b, idx) => {
            const xBase = idx * barGroupW + 10;
            const h1 = Math.round(((b.v1 || 0) / maxVal) * 98);
            const y1 = 116 - h1;
            const hasSecond = typeof b.v2 === 'number';
            const w = hasSecond
              ? Math.min(18, barGroupW * 0.34)
              : Math.min(28, barGroupW * 0.52);
            const h2 = hasSecond ? Math.round(((b.v2 || 0) / maxVal) * 98) : 0;
            const y2 = 116 - h2;
            const labelX = xBase + (hasSecond ? w + 2 : w / 2);

            return (
              <G key={`${b.label}-${idx}`}>
                <Rect
                  x={xBase}
                  y={y1}
                  width={w}
                  height={h1}
                  rx={4}
                  fill={Colours.deepTeal}
                />
                {hasSecond ? (
                  <Rect
                    x={xBase + w + 4}
                    y={y2}
                    width={w}
                    height={h2}
                    rx={4}
                    fill={Colours.warmAccent}
                  />
                ) : null}
                <SvgText
                  x={labelX}
                  y={135}
                  textAnchor="middle"
                  fontSize={10}
                  fill={Colours.textSecondary}
                  fontFamily={FontFamilies.bengali['500']}
                >
                  {b.label}
                </SvgText>
              </G>
            );
          })}
        </Svg>
      )}

      {insight ? (
        <View style={styles.insightBox}>
          <AppText variant="caption" color={Colours.textBody}>
            <AppText variant="caption" weight="bold" color={Colours.forestText}>
              {locale === 'en' ? 'Insight: ' : 'সহজ ব্যাখ্যা: '}
            </AppText>
            {insight}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colours.surfaceWhite,
    borderWidth: 1,
    borderColor: Colours.border,
    borderRadius: Radii.lg,
    borderCurve: 'continuous',
    padding: Spacing.cardPad,
    gap: Spacing.sm,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  headerText: {
    flex: 1,
    gap: 2,
  },
  legendRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  legendDot: {
    width: 9,
    height: 9,
    borderRadius: 3,
  },
  tableWrap: {
    borderRadius: Radii.sm,
    overflow: 'hidden',
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: Colours.surfaceSubtle,
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  tableRow: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colours.border,
  },
  colPeriod: {
    flex: 1.4,
  },
  colVal: {
    flex: 1,
    textAlign: 'right',
  },
  insightBox: {
    backgroundColor: Colours.softSurface,
    borderRadius: Radii.sm,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
});
