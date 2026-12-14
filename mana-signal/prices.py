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
