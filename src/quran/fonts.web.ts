// Web: the browser loads each page font from the first server that answers and keeps it in its
// cache (the service worker keeps them for offline use).
import * as Font from 'expo-font';
import { useEffect, useState } from 'react';
import { Q } from './index';

const C = Q.fontCommit;
const ALL = [
  (p: number) => `https://cdn.jsdelivr.net/gh/nuqayah/qpc-fonts@${C}/mushaf-v2/QCF2${String(p).padStart(3, '0')}.ttf`,
  (p: number) => `https://raw.githubusercontent.com/nuqayah/qpc-fonts/${C}/mushaf-v2/QCF2${String(p).padStart(3, '0')}.ttf`,
  (p: number) => `https://verses.quran.com/fonts/quran/hafs/v2/ttf/p${p}.ttf`,
];
// Pages 72 and 250: the copies at the pinned commit draw two words wrongly (3:170 «بِمَآ ءَاتَىٰهُمُ»,
// and the spacing of 13:10 «بِهِۦ وَمَنْ»). Quran.com's corrected files are used, with a copy on our site.
const FIXED: Record<number, ((p: number) => string)[]> = {
  72: [(p) => `https://verses.quran.com/fonts/quran/hafs/v2/ttf/p${p}.ttf`, (p) => `https://ahmedessam93-netizen.github.io/Awradna/quran/fonts/p${p}.ttf`],
  250: [(p) => `https://verses.quran.com/fonts/quran/hafs/v2/ttf/p${p}.ttf`, (p) => `https://ahmedessam93-netizen.github.io/Awradna/quran/fonts/p${p}.ttf`],
};
const sourcesFor = (p: number) => FIXED[p] || ALL;
export const family = (p: number) => `qcf2_${p}`;
export const TOTAL_BYTES = Q.fonts.reduce((a, f) => a + f[0], 0);

const loaded = new Set<number>();
const listeners = new Set<() => void>();
const loading = new Map<number, Promise<boolean>>();
export function loadPage(p: number): Promise<boolean> {
  if (loaded.has(p)) return Promise.resolve(true);
  let x = loading.get(p);
  if (!x) {
    x = (async () => {
      for (const src of sourcesFor(p)) {
        try {
          // load through FontFace directly so a failed server can fall through to the next
          const face = new (window as any).FontFace(family(p), `url(${src(p)})`);
          await face.load();
          (document as any).fonts.add(face);
          loaded.add(p); listeners.forEach((l) => l());
          return true;
        } catch {}
      }
      try { await Font.loadAsync({ [family(p)]: sourcesFor(p)[0](p) }); loaded.add(p); listeners.forEach((l) => l()); return true; } catch { return false; }
    })().finally(() => loading.delete(p));
    loading.set(p, x);
  }
  return x;
}
export const isLoaded = (p: number) => loaded.has(p);

// Keeping pages for use with no connection: the offline worker (public/sw.js) stores every font
// file the app fetches in the cache "tasbee-static". These read that cache, so the count shown in
// Settings is what is really on the phone.
const CACHE = 'tasbee-static';
const kept = new Set<number>();
const pageOfUrl = (u: string) => { const m = u.match(/(?:QCF2(\d{3})|\/p(\d+))\.ttf/); return m ? Number(m[1] || m[2]) : 0; };
let scanned: Promise<void> | null = null;
function scan() {
  if (!scanned) scanned = (async () => {
    try { const c = await caches.open(CACHE); (await c.keys()).forEach((r) => { const p = pageOfUrl(r.url); if (p) kept.add(p); }); } catch {}
  })();
  return scanned;
}
if (typeof window !== 'undefined') scan();
async function keep(p: number): Promise<boolean> {
  await scan();
  if (kept.has(p)) return true;
  for (const src of sourcesFor(p)) {
    try {
      const res = await fetch(src(p), { mode: 'cors' });
      if (!res.ok) continue;
      // store it here too, in case the offline worker is not running yet
      try { const c = await caches.open(CACHE); if (!(await c.match(src(p)))) await c.put(src(p), res.clone()); } catch {}
      await res.arrayBuffer(); kept.add(p); return true;
    } catch {}
  }
  return false;
}
export const isDownloaded = (p: number) => kept.has(p);
export const ensureDownloaded = (p: number) => keep(p);
export function usePageFonts(pages: number[]) {
  const [, bump] = useState(0);
  const key = pages.join(',');
  useEffect(() => {
    const l = () => bump((n) => n + 1);
    listeners.add(l);
    pages.forEach((p) => { loadPage(p).then((ok) => { if (ok) kept.add(p); }); });
    return () => { listeners.delete(l); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return pages.map((p) => loaded.has(p));
}
export async function downloadRange(from: number, to: number, onProgress?: (done: number, total: number) => void, signal?: { stop?: boolean }) {
  await scan();
  const queue: number[] = []; for (let p = from; p <= to; p++) queue.push(p);
  const total = queue.length; let done = 0; let failed = 0;
  const worker = async () => {
    while (queue.length && !signal?.stop) {
      const p = queue.shift() as number;
      if (await keep(p)) done++; else failed++;
      onProgress?.(done, total);
      if (failed >= 6 && done === 0) return; // no connection: try again later
    }
  };
  await Promise.all([worker(), worker(), worker(), worker()]);
  return { done, failed, total };
}
export const downloadedCount = () => kept.size;
/** Read what is already kept (Settings calls this when it opens). */
export const refreshDownloaded = () => scan().then(() => kept.size);
