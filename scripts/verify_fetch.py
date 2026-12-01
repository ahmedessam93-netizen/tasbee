# 1) Quran.com word data for all 604 pages (the source of the app's page glyphs)
# 2) The Quran connector (quran.ai) text of all 6236 ayahs, ar-uthmani-hafs
# 3) The King Fahd Complex page fonts, from the pinned source commit
import json, os, sys, time, urllib.request, concurrent.futures as cf
sys.path.insert(0, '/tmp/claude-0'); from mcpq import *
D = '/tmp/claude-0/qv'
META = json.load(open('/home/claude/awradna/tasbee/src/quran/meta.json'))
API = 'https://api.quran.com/api/v4/verses/by_page/%d?words=true&word_fields=code_v2,line_number,page_number,text_uthmani&fields=juz_number,hizb_number,rub_el_hizb_number,page_number,text_uthmani&per_page=300&translations='
def get(url, path, binary=False):
    if os.path.exists(path) and os.path.getsize(path) > 0: return
    for t in range(5):
        try:
            data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'curl/8.5.0'}), timeout=90).read()
            open(path, 'wb').write(data); return
        except Exception as e: err = e; time.sleep(2 + t * 2)
    raise SystemExit(f'failed {url}: {err}')
C = META['fontCommit']
jobs = [(API % p, f'{D}/api/p{p:03d}.json') for p in range(1, 605)]
jobs += [(f'https://raw.githubusercontent.com/nuqayah/qpc-fonts/{C}/mushaf-v2/QCF2{p:03d}.ttf', f'{D}/fonts/QCF2{p:03d}.ttf') for p in range(1, 605)]
with cf.ThreadPoolExecutor(12) as ex: list(ex.map(lambda j: get(*j), jobs))
print('api + fonts downloaded')
out = f'{D}/connector.json'
if not os.path.exists(out):
    sid = session()
    g, _ = rpc('tools/call', {'name': 'fetch_grounding_rules', 'arguments': {}}, sid)
    nonce = [l.split(':', 1)[1].strip() for l in g['result']['content'][0]['text'].splitlines() if l.startswith('GROUNDING_NONCE:')][0]
    text = {}
    for s in range(1, 115):
        n = META['surahs'][s - 1][2]
        args = {'ayahs': f'{s}:1-{n}', 'editions': 'ar-uthmani-hafs', 'grounding_nonce': nonce}
        while True:
            r, _ = rpc('tools/call', {'name': 'fetch_quran', 'arguments': args}, sid)
            sc = r['result']['structuredContent']
            for x in sc['results']['ar-uthmani-hafs']: text[x['ayah']] = x['text']
            c = sc['pagination']['continuation']
            if not c: break
            args = {'continuation': c, 'grounding_nonce': nonce}
    json.dump(text, open(out, 'w'), ensure_ascii=False)
print('connector ayahs:', len(json.load(open(out))))
