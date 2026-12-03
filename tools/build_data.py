# 레크 배치별 지표에서 모니터링 화면이 쓰는 자료를 만든다. 지어낸 값 없음.
# 쓰는 법: python3 tools/build_data.py <배치별_지표.csv>
import csv, json, statistics as st, sys
rows = list(csv.DictReader(open(sys.argv[1], encoding='utf-8')))
f = lambda r, k: float(r[k]) if r[k] not in ('', 'nan') else None
NOW = '2021-01-22 04:12:00'  # 이야기의 지금: 851이 03:57에 막 끝났다. 배치 번호가 아니라 시각으로 가른다(타정기가 여러 대라 번호 순서와 시간 순서가 다르다)
METRICS = {'setup': 'setup_min', 'runs': 'setup_runs', 'waste': 'startup_waste', 'rsd': 'tbl_rsd_weight', 'stop': 'prod_stop_min', 'speed': 'tbl_speed_mean'}
def state(r):
    return 'done' if r['end_dt'] <= NOW else 'running' if r['start_dt'] <= NOW else 'planned'
out = {}
for code in ['13', '17', '23']:
    rs = sorted((r for r in rows if r['code'] == code), key=lambda r: int(r['batch']))
    ys = [f(r, 'tbl_yield') for r in rs]
    med = st.median(ys); mad = st.median([abs(y - med) for y in ys])
    stats = {}
    for k, col in METRICS.items():
        v = sorted(x for x in (f(r, col) for r in rs) if x is not None); q = st.quantiles(v, n=20)
        stats[k] = {'med': round(st.median(v), 2), 'lo': round(q[0], 2), 'hi': round(q[18], 2)}
    camps = {}
    for r in rs: camps.setdefault(r['campaign'], []).append(r)
    runs = []
    for c, b in sorted(camps.items(), key=lambda kv: min(x['start_dt'] for x in kv[1]), reverse=True):
        b = sorted(b, key=lambda r: r['start_dt'])
        if b[0]['start_dt'] > NOW: continue  # 아직 시작하지 않은 묶음
        bs = []
        for r in b:
            stt = state(r)
            item = {'no': int(r['batch']), 'yield': f(r, 'tbl_yield') if stt == 'done' else None, 'state': stt, 'start': r['start_dt'][:16]}
            if stt == 'done':
                item.update({'batchYield': f(r, 'batch_yield'), 'end': r['end_dt'][:16], 'lot': int(float(r['api_batch'])),
                             'm': {k: (round(f(r, col), 2) if f(r, col) is not None else None) for k, col in METRICS.items()}})
            bs.append(item)
        runs.append({'campaign': int(c), 'from': min(x['no'] for x in bs), 'to': max(x['no'] for x in bs), 'batches': bs})
        # 과거 이력 조회에서 날짜로 거르므로 모든 묶음을 넣는다
    # 끝난 배치를 끝난 순서대로 모두 넣는다. 화면은 고른 배치 둘레만 잘라서 보여 준다. run은 그 배치가 든 연속 생산의 범위
    span = {c: (min(int(x['batch']) for x in b), max(int(x['batch']) for x in b)) for c, b in camps.items()}
    hist = [{'no': int(r['batch']), 'yield': f(r, 'tbl_yield'), 'run': '%d~%d' % span[r['campaign']], 'end': r['end_dt'][:10]} for r in sorted(rs, key=lambda r: r['end_dt']) if r['end_dt'] <= NOW]
    out[code] = {'limit': round(med - 3 * 1.4826 * mad, 3), 'median': round(med, 3), 'n': len(rs), 'stats': stats, 'runs': runs, 'history': hist}
json.dump(out, open('src/data/yieldRuns.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for c, v in out.items(): print(c, v['limit'], [(r['from'], r['to'], ''.join(x['state'][0] for x in r['batches'])) for r in v['runs']])
# 화면 글에 쓸 851과 제품 13의 값
r13 = [r for r in rows if r['code'] == '13']; b = [r for r in rows if r['batch'] == '851'][0]
def rank(v):
    o = sorted(range(len(v)), key=lambda i: v[i]); rk = [0] * len(v); i = 0
    while i < len(o):
        j = i
        while j + 1 < len(o) and v[o[j + 1]] == v[o[i]]: j += 1
        for k in range(i, j + 1): rk[o[k]] = (i + j) / 2 + 1
        i = j + 1
    return rk
def rho(a, c):
    p = [(f(r, a), f(r, c)) for r in r13 if f(r, a) is not None and f(r, c) is not None]
    x, y = rank([q[0] for q in p]), rank([q[1] for q in p]); mx, my = st.mean(x), st.mean(y)
    return round(sum((i - mx) * (j - my) for i, j in zip(x, y)) / (sum((i - mx) ** 2 for i in x) * sum((j - my) ** 2 for j in y)) ** 0.5, 2), len(p)
for a in ['setup_min', 'setup_runs', 'startup_waste', 'api_ps09', 'api_ps05', 'api_water', 'tbl_rsd_weight']: print('rho', a, rho(a, 'tbl_yield'))
for k in ['tbl_min_weight', 'tbl_max_weight', 'tbl_min_thickness', 'tbl_max_thickness', 'tbl_min_hardness', 'tbl_max_hardness', 'tbl_av_hardness', 'api_ps09', 'api_ps05', 'api_water', 'api_content', 'starch_water', 'smcc_water', 'lactose_water']:
    v = [f(r, k) for r in r13 if f(r, k) is not None]; print(k, '851=', b[k], 'med', round(st.median(v), 2), 'min', min(v), 'max', max(v))
for n in ['767', '789', '790', '694', '699', '836', '837']:
    r = [x for x in rows if x['batch'] == n][0]; print(n, r['code'], r['tbl_yield'], r['start_dt'], r['end_dt'], r['api_batch'])
print('lot205', [(r['batch'], r['code'], r['tbl_yield']) for r in rows if r['api_batch'] in ('205', '205.0')])
print('lot208', [(r['batch'], r['code'], r['tbl_yield']) for r in rows if r['api_batch'] in ('208', '208.0')][:8])
print('max setup waste others', sorted(((f(r, 'startup_waste'), r['batch']) for r in r13), reverse=True)[:4])
