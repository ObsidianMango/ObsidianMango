import csv, gzip, json, io, subprocess, pathlib, datetime, collections
out=pathlib.Path('prices')
out.mkdir(exist_ok=True)
def download(path):
    subprocess.run(['curl','-fLsS','--retry','4','-o','source.gz','https://mtgjson.com/api/v5/'+path+'.gz'],check=True)
    return gzip.open('source.gz','rt',encoding='utf-8-sig')
with download('csv/cardIdentifiers.csv') as f:
    ids={r['uuid']:r['scryfallId'] for r in csv.DictReader(f) if r.get('scryfallId')}
assert len(ids)>50000
buckets=collections.defaultdict(dict)
with download('AllPrices.json') as f:
    import ijson
    for uid,record in ijson.kvitems(f,'data',use_float=True):
        sid=ids.get(uid)
        if not sid: continue
        retail=record.get('paper',{}).get('tcgplayer',{}).get('retail',{})
        for finish,series in retail.items():
            if not series: continue
            rows=[[d,series[d]] for d in sorted(series)[-35:] if series[d] and series[d]>0]
            if rows: buckets[sid[:2]].setdefault(sid,{})[finish]=rows
assert len(buckets)==256
for k,v in buckets.items():
    (out/(k+'.json')).write_text(json.dumps(v,separators=(',',':')))

# Use the most common last quote date so a single early update cannot skew rankings.
def market(buckets, names):
    series = [(sid, finish, rows) for bucket in buckets.values()
              for sid, finishes in bucket.items() if sid in names
              for finish, rows in finishes.items() if finish in ('normal','foil','etched')]
    date = collections.Counter(rows[-1][0] for _,_,rows in series).most_common(1)[0][0]
    result = {'date':date,'windows':{}}
    for days in (1,7,30):
        prior = (datetime.date.fromisoformat(date)-datetime.timedelta(days=days)).isoformat()
        quotes = []
        for sid,finish,rows in series:
            if rows[-1][0]!=date: continue
            now = rows[-1][1]
            old = dict(rows).get(prior,0)
            if min(now,old)<2: continue
            quotes.append(dict(id=sid, f=finish, n=names[sid][0], s=names[sid][1],
                               num=names[sid][2], p=now, old=old,
                               line=[p for d,p in rows if d>=prior]))
        up=sum(q['p']>q['old'] for q in quotes)
        down=sum(q['p']<q['old'] for q in quotes)
        leaders={}
        for mode in ('pct','usd'):
            def score(q):
                return (q['p']-q['old'])/(q['old'] if mode=='pct' else 1)
            for direction,sign in [('up',1),('down',-1)]:
                seen=set()
                for q in sorted(quotes,key=score,reverse=sign==1):
                    if score(q)*sign<=0 or len(seen)>=40: break
                    if q['n'] in seen: continue
                    seen.add(q['n'])
                    leaders[q['id']+q['f']]=q
        result['windows'][days]=dict(up=up,down=down,total=len(quotes),cards=list(leaders.values()))
    return result

csv.field_size_limit(10000000)
names={}
with download('csv/cards.csv') as f:
    for r in csv.DictReader(f):
        sid=ids.get(r['uuid'])
        if sid and r.get('side')!='b' and r.get('language','English') in ('English','en'):
            names.setdefault(sid,(r['name'],r['setCode'],r['number']))
board=market(buckets,names)
assert board['windows'][7]['total']>1000
(out/'market.json').write_text(json.dumps(board,separators=(',',':')))
