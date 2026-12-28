import {
  changeText, chartGeometry, checkForm, cleanNumber, displayValue, measuredAtFor, nearestPoint, niceTicks, pairBloodPressure, shortDate, sourceLabel,
} from '../labsVitals';

const at = d => `2026-12-${d}T06:00:00.000Z`;
const pt = (value, d, extra) => ({ value, at: at(d), source: 'self', unit: 'mmHg', entryId: null, ...extra });
const vital = (key, points, unit = 'mmHg') => ({ key, label: key, unit, points });

describe('blood pressure', () => {
  const rows = pairBloodPressure([
    vital('weightKg', []),
    vital('systolic', [pt(130, 20), pt(140, 10), pt(150, '05')]),
    vital('diastolic', [pt(85, 20), pt(90, 10)]),
    vital('pulse', []),
  ]);
  it('becomes one row in place of two', () => expect(rows.map(r => r.key)).toEqual(['weightKg', 'bp', 'pulse']));
  it('pairs by time and drops a half reading', () => expect(rows[1].points.map(displayValue)).toEqual(['130/85', '140/90']));
  it('says what it was before', () => expect(changeText(rows[1])).toMatch(/^Was 140\/90 on 10 Dec/));
});

describe('change since the last value', () => {
  const change = (a, b) => changeText(vital('x', [pt(a, 20), pt(b, 10)]));
  it('states direction and amount', () => {
    expect(change(6.8, 7.2)).toMatch(/^Down 0\.4 since 10 Dec/);
    expect(change(80, 78)).toMatch(/^Up 2 since/);
    expect(change(80, 80)).toMatch(/^Same as/);
  });
  it('says nothing with one value or across units', () => {
    expect(changeText(vital('x', [pt(1, 20)]))).toBe('');
    expect(changeText(vital('x', [pt(5, 20, { unit: 'mmol/L' }), pt(90, 10), pt(95, '05')]))).toBe('');
  });
});

describe('chart', () => {
  it('has round marks that cover the values', () => {
    [[118, 142], [6.1, 7.4], [0.9, 1.1], [80, 80], [0, 0], [4000, 4100]].forEach(([lo, hi]) => {
      const t = niceTicks(lo, hi);
      expect(t[0]).toBeLessThanOrEqual(lo);
      expect(t[t.length - 1]).toBeGreaterThanOrEqual(hi);
      expect(t.length).toBeGreaterThan(1);
      expect(t.length).toBeLessThan(7);
    });
  });
  const g = chartGeometry(vital('x', [pt(3, 21), pt(2, 11), pt(1, '01')]), { width: 256, height: 200 });
  it('draws oldest first, spaced by time, higher values higher up', () => {
    expect(g.points.map(p => p.x)).toEqual([40, 140, 240]);
    expect(g.points[0].y).toBeGreaterThan(g.points[2].y);
  });
  it('centres a single value', () => expect(chartGeometry(vital('x', [pt(3, 21)]), { width: 256, height: 200 }).points[0].x).toBe(140));
  it('leaves other units off the axis', () => expect(chartGeometry(vital('x', [pt(3, 21), pt(90, 11, { unit: 'other' })]), { width: 256, height: 200 }).points).toHaveLength(1));
  it('copes with no values', () => expect(chartGeometry(vital('x', []), { width: 0, height: 200 }).points).toEqual([]));
  it('picks the nearest value to a tap', () => expect([0, 100, 500].map(x => nearestPoint(g.points, x))).toEqual([0, 1, 2]));
});

describe('form', () => {
  const rows = [{ key: 'systolic', min: 50, max: 320 }, { key: 'diastolic', min: 20, max: 260 }, { key: 'pulse', min: 25, max: 250 }];
  it('sends only what was typed', () => expect(checkForm(rows, { pulse: '72' })).toEqual({ values: [{ key: 'pulse', value: 72 }], errors: {} }));
  it('needs both halves of a blood pressure, the right way round', () => {
    expect(checkForm(rows, { systolic: '120' }).errors).toHaveProperty('diastolic');
    expect(checkForm(rows, { diastolic: '80' }).errors).toHaveProperty('systolic');
    expect(checkForm(rows, { systolic: '80', diastolic: '120' }).errors).toHaveProperty('diastolic');
    expect(checkForm(rows, { systolic: '120', diastolic: '80' }).errors).toEqual({});
  });
  it('refuses values outside the limits', () => expect(checkForm(rows, { pulse: '720' }).errors.pulse).toBe('Enter 25 to 250'));
  it('cleans typing', () => expect(['7,2', '7.2.1', 'a12b', '.5', '1.23456'].map(cleanNumber)).toEqual(['7.2', '7.21', '12', '.5', '1.234']));
});

describe('dates and sources', () => {
  const now = new Date(2026, 11, 28, 1, 30);
  it('keeps the time for today and uses midday for a past day', () => {
    expect(measuredAtFor(new Date(2026, 11, 28), now)).toBe(now.toISOString());
    expect(new Date(measuredAtFor(new Date(2026, 11, 20, 0, 5), now)).getHours()).toBe(12);
  });
  it('adds the year only when it differs', () => {
    expect(shortDate(new Date(2026, 11, 20), now)).toBe('20 Dec');
    expect(shortDate(new Date(2025, 0, 2), now)).toBe('2 Jan 2025');
  });
  it('words the source for a family member', () => {
    expect(sourceLabel('self')).toBe('Entered by you');
    expect(sourceLabel('self', 'Aarav')).toBe('Entered in the app');
  });
});
