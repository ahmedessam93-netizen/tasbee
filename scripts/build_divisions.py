#!/usr/bin/env python3
# Where each juz and each quarter-hizb (rub) begins, for khatmas of any length (7, 15, 30 days or
# a number the reader picks). Source: Quran.com API v4 (the same data the pages were built from).
# Nothing here is typed by hand.   python3 scripts/build_divisions.py
import json, os, urllib.request
OUT = os.path.join(os.path.dirname(__file__), '..', 'src', 'quran', 'divisions.json')
def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'curl/8.5.0'})
    return json.load(urllib.request.urlopen(req, timeout=90))
verses = []
for j in range(1, 31):
    page = 1
    while page:
        d = get(f'https://api.quran.com/api/v4/verses/by_juz/{j}?fields=rub_el_hizb_number,juz_number&words=false&per_page=50&page={page}')
        verses += d['verses']; page = d['pagination']['next_page']
seen = {}
for v in verses: seen[v['verse_key']] = v
vk = lambda k: tuple(map(int, k.split(':')))
vs = sorted(seen.values(), key=lambda v: vk(v['verse_key']))
assert len(vs) == 6236, len(vs)
rub, juz = [], []
for i, v in enumerate(vs):
    if i == 0 or v['rub_el_hizb_number'] != vs[i - 1]['rub_el_hizb_number']: rub.append(v['verse_key'])
    if i == 0 or v['juz_number'] != vs[i - 1]['juz_number']: juz.append(v['verse_key'])
assert len(rub) == 240 and len(juz) == 30, (len(rub), len(juz))
assert juz == rub[::8], 'every juz starts a rub'
json.dump({'source': 'Quran.com API v4, verses by juz (juz_number, rub_el_hizb_number)', 'juz': juz, 'rub': rub}, open(OUT, 'w'), ensure_ascii=False, separators=(',', ':'))
print('juz starts:', ' '.join(juz))
