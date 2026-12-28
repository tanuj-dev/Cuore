/* Labs and Vitals: pure helpers, so the pairing, chart and wording rules can be tested without a
 * screen. The list of parameters, their units and limits come from the server, which shares them
 * with CuoreMD. */

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const SOURCE_LABEL = { self: 'Entered by you', doctor: 'From your doctor', device: 'From your device' };

export const sourceLabel = (source, memberName) =>
  source === 'self' && memberName ? 'Entered in the app' : source === 'doctor' && memberName ? 'From the doctor' : SOURCE_LABEL[source] || '';

export const rowSource = (row, point, memberName) =>
  row.derived && point.source === 'self' ? 'From height and weight' : sourceLabel(point.source, memberName);

/** "20 Dec", with the year when it is not this one. */
export function shortDate(at, now = new Date()) {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  return d.getFullYear() === now.getFullYear() ? day : `${day} ${d.getFullYear()}`;
}

/** Two digits after the point at most, without trailing zeros. */
export const formatValue = v => String(Math.round(Number(v) * 100) / 100);

/**
 * Blood pressure is one reading of two numbers, but the shared list keeps systolic and diastolic
 * apart. Pair them by time; a half with no partner is left out, since it is not a reading.
 */
export function pairBloodPressure(vitals) {
  const sys = vitals.find(v => v.key === 'systolic');
  const dia = vitals.find(v => v.key === 'diastolic');
  if (!sys || !dia) return vitals;
  const other = new Map(dia.points.map(p => [`${p.at}|${p.source}`, p]));
  const points = sys.points
    .map(p => ({ ...p, second: other.get(`${p.at}|${p.source}`)?.value }))
    .filter(p => p.second !== undefined);
  const bp = { key: 'bp', label: 'Blood pressure', short: 'BP', unit: sys.unit, derived: false, points };
  return vitals.flatMap(v => (v.key === 'systolic' ? [bp] : v.key === 'diastolic' ? [] : [v]));
}

export const displayValue = p =>
  p.second === undefined ? formatValue(p.value) : `${formatValue(p.value)}/${formatValue(p.second)}`;

/** Points in the parameter's own unit. A lab that reported another unit cannot share the axis. */
export const chartable = row => row.points.filter(p => !p.unit || p.unit === row.unit);

/** How the latest value compares with the one before. States the change, never judges it. */
export function changeText(row) {
  const [a, b] = chartable(row);
  if (!a || !b || a !== row.points[0]) return '';
  const when = shortDate(b.at);
  if (a.second !== undefined) {
    return a.value === b.value && a.second === b.second ? `Same as ${when}` : `Was ${displayValue(b)} on ${when}`;
  }
  const diff = Math.round((a.value - b.value) * 100) / 100;
  if (!diff) return `Same as ${when}`;
  return `${diff > 0 ? 'Up' : 'Down'} ${formatValue(Math.abs(diff))} since ${when}`;
}

/** Round axis marks covering lo..hi: 3 to 5 of them, at 1, 2 or 5 times a power of ten. */
export function niceTicks(lo, hi) {
  let min = lo;
  let max = hi;
  if (min === max) {
    const pad = Math.abs(min) * 0.1 || 1;
    min = Math.max(0, min - pad);
    max += pad;
  }
  const raw = (max - min) / 3;
  const base = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map(m => m * base).find(s => s >= raw);
  const first = Math.floor(min / step);
  const last = Math.ceil(max / step);
  return Array.from({ length: last - first + 1 }, (_, i) => Number(((first + i) * step).toPrecision(8)));
}

/**
 * Pixel positions for a chart `width` x `height`. The x axis is real time, so a six-month gap
 * looks like one. Returns points oldest first.
 */
export function chartGeometry(row, { width, height, left = 40, right = 16, top = 12, bottom = 26 }) {
  const points = [...chartable(row)].reverse();
  if (!points.length) return { points: [], ticks: [] };
  const values = points.flatMap(p => (p.second === undefined ? [p.value] : [p.value, p.second]));
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const [lo, hi] = [ticks[0], ticks[ticks.length - 1]];
  const y = v => top + (1 - (v - lo) / (hi - lo)) * (height - top - bottom);
  const times = points.map(p => new Date(p.at).getTime());
  const [t0, t1] = [times[0], times[times.length - 1]];
  const plot = width - left - right;
  const x = t => (t1 === t0 ? left + plot / 2 : left + ((t - t0) / (t1 - t0)) * plot);
  return {
    points: points.map((p, i) => ({ ...p, x: x(times[i]), y: y(p.value), y2: p.second === undefined ? undefined : y(p.second) })),
    ticks: ticks.map(v => ({ value: v, y: y(v) })),
  };
}

export const nearestPoint = (points, x) =>
  points.reduce((best, p, i) => (Math.abs(p.x - x) < Math.abs(points[best].x - x) ? i : best), 0);

/** What the form sends. Midday for a past day, so it stays on that day in every timezone. */
export function measuredAtFor(date, now = new Date()) {
  const d = new Date(date);
  if (d.toDateString() === now.toDateString()) return now.toISOString();
  d.setHours(12, 0, 0, 0);
  return d.toISOString();
}

/** Digits and one decimal point; a comma from some keyboards counts as the point. */
export function cleanNumber(text) {
  const [whole, ...rest] = String(text).replace(',', '.').replace(/[^0-9.]/g, '').split('.');
  return rest.length ? `${whole}.${rest.join('').slice(0, 3)}` : whole;
}

/** Check the form with the limits the server sent. Returns { values, errors }. */
export function checkForm(rows, typed) {
  const values = [];
  const errors = {};
  rows.forEach(r => {
    const text = String(typed[r.key] ?? '').trim();
    if (!text) return;
    const n = Number(text);
    if (!Number.isFinite(n) || n < r.min || n > r.max) errors[r.key] = `Enter ${r.min} to ${r.max}`;
    else values.push({ key: r.key, value: n });
  });
  const has = k => !!String(typed[k] ?? '').trim();
  if (has('systolic') && !has('diastolic')) errors.diastolic = 'Enter this too';
  if (has('diastolic') && !has('systolic')) errors.systolic = 'Enter this too';
  if (!errors.systolic && !errors.diastolic && has('systolic') && Number(typed.diastolic) >= Number(typed.systolic)) {
    errors.diastolic = 'Must be below the upper number';
  }
  return { values, errors };
}

