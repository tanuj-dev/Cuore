import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Line, Polyline, Text as SvgText } from 'react-native-svg';
import { Text } from '../../components/ui/Text';
import { font, spacing, useTheme } from '../../theme';
import { chartGeometry, displayValue, formatValue, nearestPoint, shortDate } from '../../utils/labsVitals';

/* Upper and lower blood pressure. The pair is checked for colour blindness and contrast on both
 * card backgrounds; neither is a status colour, because this chart does not grade a reading. */
export function useSeriesColors() {
  const t = useTheme();
  return t.isDark ? [t.brand, '#d9713a'] : [t.brand, '#c2410c'];
}

const HEIGHT = 220;

/** Progress over time. Tap or drag anywhere to read the nearest value. */
export default function TrendChart({ row }) {
  const t = useTheme();
  const colors = useSeriesColors();
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState(null);
  const { points, ticks } = chartGeometry(row, { width, height: HEIGHT });
  const last = points.length - 1;
  const at = picked === null || picked > last ? last : picked;
  const sel = points[at];
  const paired = sel?.y2 !== undefined;
  const pick = e => points.length && setPicked(nearestPoint(points, e.nativeEvent.locationX));
  const series = paired ? ['y', 'y2'] : ['y'];
  const axis = { fontSize: 11, fontFamily: 'Poppins-Medium', fill: t.textMuted };

  return (
    <View>
      {sel ? (
        <View style={styles.readout}>
          <Text style={[font.h1, { color: t.text }]}>
            {displayValue(sel)}
            <Text style={[font.small, { color: t.textMuted }]}>{` ${row.unit}`}</Text>
          </Text>
          <Text style={[font.small, { color: t.textMuted }]}>{shortDate(sel.at)}</Text>
        </View>
      ) : null}
      <View
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
        style={styles.plot}
        accessible
        accessibilityRole="image"
        accessibilityLabel={`${row.label} chart, ${points.length} readings. All of them are listed below.`}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={pick}
        onResponderMove={pick}>
        {width && points.length ? (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            {ticks.map(k => (
              <React.Fragment key={k.value}>
                <Line x1={40} x2={width - 16} y1={k.y} y2={k.y} stroke={t.border} strokeWidth={1} />
                <SvgText {...axis} x={32} y={k.y + 4} textAnchor="end">{formatValue(k.value)}</SvgText>
              </React.Fragment>
            ))}
            {last > 0 ? (
              <>
                <SvgText {...axis} x={points[0].x} y={HEIGHT - 6} textAnchor="start">{shortDate(points[0].at)}</SvgText>
                <SvgText {...axis} x={points[last].x} y={HEIGHT - 6} textAnchor="end">{shortDate(points[last].at)}</SvgText>
              </>
            ) : (
              <SvgText {...axis} x={points[0].x} y={HEIGHT - 6} textAnchor="middle">{shortDate(points[0].at)}</SvgText>
            )}
            <Line x1={sel.x} x2={sel.x} y1={12} y2={HEIGHT - 26} stroke={t.textMuted} strokeWidth={1} />
            {series.map((k, s) => (
              <React.Fragment key={k}>
                <Polyline
                  points={points.map(p => `${p.x},${p[k]}`).join(' ')}
                  fill="none"
                  stroke={colors[s]}
                  strokeWidth={2}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {points.map((p, i) => (
                  <Circle key={i} cx={p.x} cy={p[k]} r={i === at ? 6 : 4} fill={colors[s]} stroke={t.surface} strokeWidth={2} />
                ))}
              </React.Fragment>
            ))}
          </Svg>
        ) : null}
      </View>
      {paired ? (
        <View style={styles.legend}>
          {['Upper (systolic)', 'Lower (diastolic)'].map((name, s) => (
            <View key={name} style={styles.legendItem}>
              <View style={[styles.key, { backgroundColor: colors[s] }]} />
              <Text style={[font.small, { color: t.textMuted }]}>{name}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  readout: { marginBottom: spacing.sm },
  plot: { height: HEIGHT },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.lg, marginTop: spacing.sm },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  key: { width: 14, height: 3, borderRadius: 2 },
});
