# 레크 배치별 지표에서 모니터링 화면이 쓰는 자료(yieldRuns.json)와 물어보기가 쓰는 자료(chatRuns.json)를 만든다. 지어낸 값 없음.
# 쓰는 법: python3 tools/build_data.py <배치별_지표.csv>
# 입력은 레크 공개 자료를 배치 한 줄로 정리한 CSV다(저장소에 없다). 쓰는 열: batch, code, campaign, start_dt, end_dt, tbl_yield, api_batch, setup_min, setup_runs, startup_waste, tbl_rsd_weight
import csv, json, statistics as st, sys
rows = list(csv.DictReader(open(sys.argv[1], encoding='utf-8')))
f = lambda r, k: float(r[k]) if r[k] not in ('', 'nan') else None
METRICS = {'setup': 'setup_min', 'runs': 'setup_runs', 'waste': 'startup_waste', 'rsd': 'tbl_rsd_weight'}
NOW = '2021-01-22 04:12:00'  # 이야기의 지금: 851이 03:57에 막 끝났다. 배치 번호가 아니라 시각으로 가른다(타정기가 여러 대라 번호 순서와 시간 순서가 다르다)
def state(r):
    return 'done' if r['end_dt'] <= NOW else 'running' if r['start_dt'] <= NOW else 'planned'
out = {}
chat = {}
for code in ['13', '17', '23']:
    rs = sorted((r for r in rows if r['code'] == code), key=lambda r: int(r['batch']))
    ys = [f(r, 'tbl_yield') for r in rs]
    med = st.median(ys); mad = st.median([abs(y - med) for y in ys])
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
                # 타정이 끝난 시점에 알 수 있는 값만 넣는다(배치 수율, 완제품 시험 값은 그때 없다)
                item.update({'end': r['end_dt'][:16], 'lot': int(float(r['api_batch']))})
            bs.append(item)
        runs.append({'from': min(x['no'] for x in bs), 'to': max(x['no'] for x in bs), 'batches': bs})
        # 과거 이력 조회에서 날짜로 거르므로 모든 묶음을 넣는다
    out[code] = {'limit': round(med - 3 * 1.4826 * mad, 3), 'median': round(med, 3), 'runs': runs}
    # 물어보기용: 제품의 배치 수, 지표별 평소 범위(가운데 값과 5%, 95% 자리), 끝난 배치 전부, 끝난 배치의 지표 값
    stats = {}
    for k, col in METRICS.items():
        v = sorted(x for x in (f(r, col) for r in rs) if x is not None); q = st.quantiles(v, n=20)
        stats[k] = {'med': round(st.median(v), 2), 'lo': round(q[0], 2), 'hi': round(q[18], 2)}
    span = {c: (min(int(x['batch']) for x in b), max(int(x['batch']) for x in b)) for c, b in camps.items()}
    hist = [{'no': int(r['batch']), 'yield': f(r, 'tbl_yield'), 'run': '%d~%d' % span[r['campaign']], 'end': r['end_dt'][:10]} for r in sorted(rs, key=lambda r: r['end_dt']) if r['end_dt'] <= NOW]
    shown = {x['no'] for r in runs for x in r['batches'] if x['state'] == 'done'}
    m = {str(int(r['batch'])): {k: (round(f(r, col), 2) if f(r, col) is not None else None) for k, col in METRICS.items()} for r in rs if int(r['batch']) in shown}
    chat[code] = {'n': len(rs), 'stats': stats, 'history': hist, 'm': m}
json.dump(out, open('src/data/yieldRuns.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
json.dump(chat, open('src/data/chatRuns.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
for c, v in out.items(): print(c, v['limit'], [(r['from'], r['to'], ''.join(x['state'][0] for x in r['batches'])) for r in v['runs']])
