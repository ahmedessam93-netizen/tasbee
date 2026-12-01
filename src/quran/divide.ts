// Khatmas of any length. The Quran is cut into N daily portions, each read in five sittings after
// the five prayers, with the same rules the seven weekly ahzab were built with (build_quran.py):
//   - a day starts at a juz when the length divides thirty (15 days: two juz a day; 30: one juz),
//     at every k-th quarter-hizb when it divides 240 (60 days: one hizb a day), otherwise at the
//     quarter-hizb nearest to an equal share;
//   - a sitting starts at a quarter-hizb or at a surah (with its title and basmala), nearest to an
//     equal fifth of the day, never closer than 8% to the one before;
//   - the weight of a passage is its length in printed lines, word by word.
// Seven days keeps the seven traditional ahzab exactly. Nothing here is typed by hand: the cut
// points come from divisions.json (Quran.com), the lines and words from the mushaf pages.
import AYAHS_RAW from './ayahs.json';
import DIV from './divisions.json';
import { PAGES, PARTS, Part, Q, Sitting, sittingRange } from './index';

const AYAHS = AYAHS_RAW as unknown as [number, number][][];
const AD = '٠١٢٣٤٥٦٧٨٩';
const arn = (n: number | string) => String(n).replace(/[0-9]/g, (d) => AD[+d]);
const tri = (x: number): [number, number, number] => [Math.floor(x / 10000), Math.floor(x / 100) % 100, x % 100];

/** Every ayah start, in order: where a portion beginning there starts (a surah keeps its title and
 *  basmala), the weight read before it, and whether a quarter-hizb or juz starts there. */
type Mark = { s: number; a: number; at: number; cum: number; rub: boolean; juz: boolean };
let MARKS: Mark[] | null = null; let TOTAL = 0;
function marks(): Mark[] {
  if (MARKS) return MARKS;
  const rub = new Set(DIV.rub); const juz = new Set(DIV.juz);
  const starts: { s: number; a: number; first: number }[] = [];
  AYAHS.forEach((list, si) => list.forEach(([f], ai) => starts.push({ s: si + 1, a: ai + 1, first: f })));
  starts.sort((x, y) => x.first - y.first);
  const out: Mark[] = []; let i = 0; let cum = 0; let pending: { at: number; cum: number } | null = null;
  for (let p = 1; p <= PAGES.length; p++) {
    const Wp = Q.lineW[p - 1];
    PAGES[p - 1].forEach((line, li) => {
      if (line[0] === 's' || line[0] === 'b') {
        if (!pending) pending = { at: p * 10000 + li * 100, cum };
        if (line[0] === 'b') cum += 0.5;
        return;
      }
      (line as [string, number | number[]][]).forEach((word, wi) => {
        const at = p * 10000 + li * 100 + wi;
        if (i < starts.length && starts[i].first === at) {
          const { s, a } = starts[i]; const key = `${s}:${a}`;
          const keep = a === 1 && pending;
          out.push({ s, a, at: keep ? pending!.at : at, cum: keep ? pending!.cum : cum, rub: rub.has(key), juz: juz.has(key) });
          i++;
        }
        const w = word[1]; cum += (typeof w === 'number' ? w : w[0] + w[1]) / Wp;
        pending = null;
      });
    });
  }
  TOTAL = cum; MARKS = out;
  return out;
}

const vk = (m: Mark) => `${m.s}:${m.a}`;
/** The span from mark i up to (not including) mark j. */
function span(i: number, j: number) {
  const M = marks(); const a = M[i]; const end = j < M.length ? M[j - 1] : M[M.length - 1];
  const last = AYAHS[end.s - 1][end.a - 1][1];
  const w = (j < M.length ? M[j].cum : TOTAL) - a.cum;
  return { from: tri(a.at), to: tri(last), w: Math.round(w * 100) / 100, v: [vk(a), vk(end)] as [string, string], s: [a.s, end.s] as [number, number] };
}

/** Pick `cuts` cut points among candidate marks, each nearest to an equal share, in order. */
function choose(cands: number[], base: number, total: number, parts: number, gap: number): number[] | null {
  const M = marks(); const chosen: number[] = []; let last = 0;
  for (let k = 1; k < parts; k++) {
    const target = total * k / parts; const left = parts - 1 - k;
    const pool = cands.filter((c) => M[c].cum - base > last + total * gap);
    const usable = left ? pool.slice(0, Math.max(1, pool.length - left)) : pool;
    if (!usable.length) return null;
    let best = usable[0];
    for (const c of usable) if (Math.abs(M[c].cum - base - target) < Math.abs(M[best].cum - base - target)) best = c;
    chosen.push(best); last = M[best].cum - base;
  }
  return chosen;
}

/** The five sittings of the portion from mark i to mark j. */
function sittings(i: number, j: number): Sitting[] {
  const M = marks(); const base = M[i].cum; const total = (j < M.length ? M[j].cum : TOTAL) - base;
  const inner = Array.from({ length: j - i - 1 }, (_, k) => i + 1 + k);
  const quarters = inner.filter((c) => M[c].a === 1 || M[c].rub);
  const cuts = (quarters.length >= 6 && choose(quarters, base, total, 5, 0.08)) || choose(inner, base, total, 5, 0.08) || choose(inner, base, total, 5, 0);
  const bounds = [i, ...(cuts || []), j];
  return bounds.slice(0, -1).map((b, k) => { const x = span(b, bounds[k + 1]); return { from: x.from, to: x.to, w: x.w, v: x.v }; });
}

function juzName(first: number, n: number) {
  if (n === 1) return `الجزء ${arn(first)}`;
  if (n === 2) return `الجزءان ${arn(first)} و${arn(first + 1)}`;
  return `الأجزاء ${arn(first)} – ${arn(first + n - 1)}`;
}

const cache: Record<number, Part[]> = {};
export const MIN_DAYS = 3; export const MAX_DAYS = 60;
export const clampDays = (n: any) => { const x = Math.round(Number(n)); return Number.isFinite(x) ? Math.max(MIN_DAYS, Math.min(MAX_DAYS, x)) : 7; };

/** The daily portions of a khatma of n days. */
export function partsFor(days: number): Part[] {
  const n = clampDays(days);
  if (n === 7) return PARTS;
  if (cache[n]) return cache[n];
  const M = marks();
  let starts: number[];
  if (30 % n === 0) {
    const step = 30 / n; const juzAt = M.map((m, k) => (m.juz ? k : -1)).filter((k) => k >= 0);
    starts = Array.from({ length: n }, (_, d) => juzAt[d * step]);
  } else if (240 % n === 0) {
    // an equal number of quarter-hizbs a day (60 days: one hizb a day)
    const step = 240 / n; const rubAt = M.map((m, k) => (m.rub ? k : -1)).filter((k) => k >= 0);
    starts = Array.from({ length: n }, (_, d) => rubAt[d * step]);
  } else {
    const rubs = M.map((m, k) => (m.rub ? k : -1)).filter((k) => k > 0);
    starts = [0, ...(choose(rubs, 0, TOTAL, n, 0) || [])];
  }
  const parts: Part[] = starts.map((a, d) => {
    const b = d + 1 < starts.length ? starts[d + 1] : M.length;
    const x = span(a, b); const sits = sittings(a, b);
    // thirty days: the title already says which juz, so the name gives its surahs and ayahs
    const name = 30 % n === 0 && n !== 30 ? juzName(d * (30 / n) + 1, 30 / n) : sittingRange({ from: x.from, to: x.to, w: x.w, v: x.v });
    return { name, surahs: x.s, pages: [x.from[0], x.to[0]], w: x.w, sittings: sits };
  });
  cache[n] = parts;
  return parts;
}

/** For tests: the same rules applied to the seven ahzab' own day starts must give their sittings. */
export function _sittingsAt(firstSurahs: number[]): Sitting[][] {
  const M = marks(); const idx = firstSurahs.map((s) => M.findIndex((m) => m.s === s && m.a === 1));
  return idx.map((a, d) => sittings(a, d + 1 < idx.length ? idx[d + 1] : M.length));
}
