import React from 'react';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { chartGeometry } from '../../utils/labsVitals';
import { useSeriesColors } from './TrendChart';

const SIZE = { width: 72, height: 36 };
const PAD = { left: 5, right: 5, top: 5, bottom: 5 };

/** The shape of the last few readings. The numbers are beside it, so it is hidden from readers. */
export default function Sparkline({ row }) {
  const [first, second] = useSeriesColors();
  const { points } = chartGeometry({ ...row, points: row.points.slice(0, 10) }, { ...SIZE, ...PAD });
  if (points.length < 2) return null;
  const last = points[points.length - 1];
  const line = key => points.map(p => `${p.x},${p[key]}`).join(' ');
  return (
    <Svg {...SIZE} accessible={false}>
      <Polyline points={line('y')} fill="none" stroke={first} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
      <Circle cx={last.x} cy={last.y} r={3.5} fill={first} />
      {last.y2 !== undefined ? (
        <>
          <Polyline points={line('y2')} fill="none" stroke={second} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
          <Circle cx={last.x} cy={last.y2} r={3.5} fill={second} />
        </>
      ) : null}
    </Svg>
  );
}
