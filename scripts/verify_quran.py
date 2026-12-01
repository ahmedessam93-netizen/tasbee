#!/usr/bin/env python3
# Checks the whole mushaf in the app against the Quran connector (quran.ai, ar-uthmani-hafs) and
# Quran.com: every letter, haraka and mark of 6,236 ayahs; every glyph word, page and line; the
# ayah positions used for listening; and every page font byte for byte. Data is fetched by
# scripts/verify_fetch.py into /tmp/claude-0/qv.   python3 scripts/verify_quran.py
import json, hashlib, unicodedata, collections, sys
from fontTools.ttLib import TTFont
D = '/tmp/claude-0/qv'; A = '/home/claude/awradna/tasbee/src/quran'
META = json.load(open(f'{A}/meta.json')); PAGES = json.load(open(f'{A}/pages.json')); AYAHS = json.load(open(f'{A}/ayahs.json'))
CON = json.load(open(f'{D}/connector.json'))
fail = collections.defaultdict(list)
vk = lambda k: tuple(map(int, k.split(':')))
words, verses = {}, {}
for p in range(1, 605):
    for v in json.load(open(f'{D}/api/p{p:03d}.json'))['verses']:
        verses[v['verse_key']] = v
        for w in v['words']: words[(v['verse_key'], w['position'])] = w
order = sorted(words, key=lambda k: (*vk(k[0]), k[1]))
# --- counts
if len(verses) != 6236: fail['count'].append(f'verses {len(verses)}')
if len(CON) != 6236: fail['count'].append(f'connector {len(CON)}')
types = collections.Counter(words[k]['char_type_name'] for k in order)
if types['word'] != 77429 or types['end'] != 6236: fail['count'].append(str(types))
for s in range(1, 115):
    n = sum(1 for k in CON if vk(k)[0] == s)
    if n != META['surahs'][s - 1][2] or n != len(AYAHS[s - 1]): fail['count'].append(f'surah {s}: connector {n}, app {META["surahs"][s-1][2]}/{len(AYAHS[s-1])}')
# --- 1. letter by letter, every mark: connector text vs the words the app's glyphs stand for
def diff(a, b):
    i = next((i for i in range(min(len(a), len(b))) if a[i] != b[i]), min(len(a), len(b)))
    show = lambda s: ' '.join(f'U+{ord(c):04X}' for c in s[max(0, i - 2):i + 3])
    return f'at char {i}: connector [{show(a)}] app [{show(b)}]'
chars = 0
for key in sorted(CON, key=vk):
    con = CON[key]
    app_words = ' '.join(words[(key, i)]['text_uthmani'] for i in range(1, 400) if (key, i) in words and words[(key, i)]['char_type_name'] == 'word')
    chars += len(con)
    meemless = lambda x: x.replace('\u06ed', '').replace('\u06e2', '')
    if con != app_words and meemless(con) == meemless(app_words): fail['meem_encoding'].append(key); continue
    if con != app_words and unicodedata.normalize('NFC', meemless(con)) == unicodedata.normalize('NFC', meemless(app_words)): fail['mark_order'].append(key); continue
    if con != app_words:
        tag = 'same after NFC' if unicodedata.normalize('NFC', con) == unicodedata.normalize('NFC', app_words) else 'DIFFERENT'
        fail['text'].append(f'{key} {tag} {diff(con, app_words)}')
    if verses[key].get('text_uthmani') not in (None, con): fail['verse_text'].append(key)
# --- 2. every glyph on every page: the app's pages are exactly the source words, in order, on their lines
flat = []
for p, L in enumerate(PAGES, 1):
    for li, line in enumerate(L):
        if line and line[0] in ('s', 'b'): continue
        for wi, w in enumerate(line): flat.append((p, li, wi, w[0]))
src = [words[k]['code_v2'] for k in order]
if len(flat) != len(src): fail['glyphs'].append(f'app has {len(flat)} words, source {len(src)}')
for (p, li, wi, g), k in zip(flat, order):
    w = words[k]
    if g != w['code_v2']: fail['glyphs'].append(f'{k}: glyph differs on page {p}')
    if p != w['page_number']: fail['glyphs'].append(f'{k}: page {p} vs {w["page_number"]}')
# lines: each text line holds exactly the source line's words (the one known correction excepted)
moved = []
for p, L in enumerate(PAGES, 1):
    textlines = [line for line in L if not (line and line[0] in ('s', 'b'))]
    srcl = collections.defaultdict(list)
    for k in order:
        if words[k]['page_number'] == p: srcl[words[k]['line_number']].append((k, words[k]['code_v2']))
    for li, line in enumerate(L):
        if line and line[0] in ('s', 'b'): continue
        ln = li + 1
        if [w[0] for w in line] != [g for _, g in srcl.get(ln, [])]: moved.append(f'page {p} line {ln}')
# --- 3. ayah positions used for listening and highlighting
pos = {}
for (p, li, wi, g), k in zip(flat, order): pos[k] = p * 10000 + li * 100 + wi
for s in range(1, 115):
    for a, (f, t) in enumerate(AYAHS[s - 1], 1):
        key = f'{s}:{a}'; ks = [k for k in [(key, i) for i in range(1, 400)] if k in words]
        if f != pos[ks[0]] or t != pos[ks[-1]]: fail['ayah_pos'].append(key)
# --- 4. fonts: byte-identical to the King Fahd Complex files at the pinned source commit; every glyph present
for p in range(1, 605):
    fp = f'{D}/qc/p{p}.ttf' if p in (72, 250) else f'{D}/fonts/QCF2{p:03d}.ttf'
    b = open(fp, 'rb').read()
    if [len(b), hashlib.sha256(b).hexdigest()] != META['fonts'][p - 1]: fail['fonts'].append(f'page {p}')
    cm = TTFont(fp).getBestCmap()
    for k in order:
        if words[k]['page_number'] == p and not all(ord(c) in cm for c in words[k]['code_v2'] if c != ' '): fail['fonts'].append(f'{k} glyph missing')
print(f'checked {len(CON)} ayahs, {chars} characters (letters, harakat and marks), {len(flat)} glyph words on 604 pages')
print('lines that differ from the source line numbers:', moved)
for k in ['meem_encoding', 'mark_order']: print(f'{k}: {len(fail[k])} ayahs (same letters and harakat; only how Unicode writes the small meem / the order of stacked marks)')
for k in ['count', 'text', 'verse_text', 'glyphs', 'ayah_pos', 'fonts']:
    print(f'{k}: {len(fail[k])} problems', fail[k][:15])
