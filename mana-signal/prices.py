import csv, gzip, json, subprocess, pathlib, datetime, collections
from functools import lru_cache
out=pathlib.Path('prices')
out.mkdir(exist_ok=True)
def download(path):
    subprocess.run(['curl','-fLsS','--retry','4','-o','source.gz','https://mtgjson.com/api/v5/'+path+'.gz'],check=True)
    return gzip.open('source.gz','rt',encoding='utf-8-sig')
ids = {}
oracle_ids = {}
with download('csv/cardIdentifiers.csv') as f:
    for row in csv.DictReader(f):
        printing = row.get('scryfallId')
        if printing:
            ids[row['uuid']] = printing
            if row.get('scryfallOracleId'):
                oracle_ids[printing] = row['scryfallOracleId']
assert len(ids)>50000
buckets=collections.defaultdict(dict)
finishes = ('normal', 'foil', 'etched')
buylists = collections.defaultdict(dict)


def collect_buylist(offers, printing, vendor):
    if vendor.get('currency', '').upper() != 'USD':
        return
    for finish, prices in vendor.get('buylist', {}).items():
        if finish not in finishes or not prices:
            continue
        date = max(prices)
        previous = offers[printing].get(finish)
        if not previous or date > previous[0]:
            # Preserve a zero observation instead of showing an earlier offer.
            offers[printing][finish] = [date, prices[date] or 0]


with download('AllPrices.json') as f:
    import ijson
    for uid,record in ijson.kvitems(f,'data',use_float=True):
        sid=ids.get(uid)
        if not sid: continue
        paper = record.get('paper', {})
        collect_buylist(buylists, sid, paper.get('cardkingdom', {}))
        retail=paper.get('tcgplayer',{}).get('retail',{})
        for finish,series in retail.items():
            if not series: continue
            # Keep MTGJSON's full history when seeding and updating the archive.
            rows = [[date, price] for date, price in sorted(series.items()) if price and price > 0]
            if rows: buckets[sid[:2]].setdefault(sid,{})[finish]=rows
assert len(buckets)==256
# Read the last published snapshot before writing. Fail closed if unavailable.
subprocess.run(['git','fetch','--depth=1','origin','refs/heads/mana-prices'],check=True)
for k,v in buckets.items():
    old=json.loads(subprocess.check_output(['git','show','FETCH_HEAD:'+k+'.json']))
    for sid,finishes in old.items():
        for f,rows in finishes.items():
            target=v.setdefault(sid,{})
            merged=dict(rows)
            merged.update(target.get(f,[]))
            target[f]=sorted(merged.items())
    (out/(k+'.json')).write_text(json.dumps(v,separators=(',',':')))
@lru_cache(maxsize=2048)
def quote_day(date):
    return datetime.date.fromisoformat(date).toordinal()


def analytics(series,names,date):
    moves=collections.defaultdict(list)
    sets=collections.defaultdict(list)
    scans=collections.defaultdict(list)
    for sid,f,rows in series:
        recent=rows[-400:]
        for (d0,p0),(d1,p1) in zip(recent,recent[1:]):
            # Historical returns use quotes available on each date.
            if d1 <= date and min(p0,p1) >= 2 and quote_day(d1)-quote_day(d0) == 1:
                moves[d1].append(max(-.25,min(.25,p1/p0-1)))
        if rows[-1][0] != date or len(rows) < 31 or rows[-1][1] < 2: continue
        n,s,num=names[sid]
        data=dict(rows[-31:])
        if (datetime.date.fromisoformat(date)-datetime.date.fromisoformat(rows[-31][0])).days!=30: continue
        line=list(data.values())
        p=line[-1]
        old=line[-8]
        if old<2: continue
        sets[s].append(p/old-1)
        a=dict(id=sid,n=n,s=s,num=num,f=f,p=p,old=old,line=line)
        if p>max(line[:-1])*1.02: scans['Breakouts'].append((p/max(line[:-1]),a))
        if p<min(line[:-1])*.98: scans['New lows'].append((min(line[:-1])/p,a))
        if p>=50: scans['High value'].append((abs(p-old),a))
        changes=[y-x for x,y in zip(line[-15:],line[-14:])]
        total=sum(map(abs,changes))
        if total:
            rsi=100*sum(max(x,0) for x in changes)/total
            if rsi<30 and p<old: scans['Oversold'].append((1-p/old,a))
    def leaders(items):
        seen=set()
        for _,a in sorted(items,key=lambda x:-x[0]):
            if a['n'] in seen: continue
            yield a
            seen.add(a['n'])
            if len(seen)==20: break
    import statistics
    index=[]
    value=100
    for d,returns in sorted(moves.items()):
        if len(returns)<500: continue
        value*=1+statistics.mean(returns)
        index.append([d,round(value,5)])
    return dict(index=index,scans={k:list(leaders(v)) for k,v in scans.items()},
                sets=sorted([[s,round(statistics.mean(max(-.25,min(.25,x)) for x in v)*100,2),len(v)] for s,v in sets.items() if len(v)>=50],key=lambda x:-x[1])[:8])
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
            old = dict(rows[-35:]).get(prior,0)
            if min(now,old)<2: continue
            quotes.append(dict(id=sid, f=finish, n=names[sid][0], s=names[sid][1],
                               num=names[sid][2], p=now, old=old,
                               line=[p for d,p in rows[-35:] if d>=prior]))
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
    result.update(analytics(series,names,date))
    return result


def trading_snapshots(buckets, names, oracle_ids, buylists, date):
    """Group one dated retail snapshot and latest cash buylist by card and finish."""
    anchor = datetime.date.fromisoformat(date)
    week = (anchor - datetime.timedelta(days=7)).isoformat()
    month = (anchor - datetime.timedelta(days=30)).isoformat()
    files = collections.defaultdict(dict)
    for printing, oracle in oracle_ids.items():
        if printing not in names:
            continue
        _, set_code, collector_number = names[printing]
        quotes = buckets.get(printing[:2], {}).get(printing, {})
        offers = buylists.get(printing, {})
        for finish in finishes:
            recent = dict(quotes.get(finish, [])[-35:])
            current = recent.get(date)
            offer = offers.get(finish)
            if not current and not (offer and offer[1] > 0):
                continue
            row = {'id': printing, 'set': set_code, 'number': collector_number}
            if current:
                row.update(price=current, week=recent.get(week), month=recent.get(month))
            if offer and offer[1] > 0:
                row['buylist'] = offer
            files[oracle[:2]].setdefault(oracle, {}).setdefault(finish, []).append(row)
    return files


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
snapshots = trading_snapshots(buckets, names, oracle_ids, buylists, board['date'])
assert len(snapshots) == 256
for prefix, cards in snapshots.items():
    (out / ('trade-' + prefix + '.json')).write_text(
        json.dumps({'date': board['date'], 'cards': cards}, separators=(',', ':'))
    )

# Large collections can value holdings without loading hundreds of history files.
latest_quotes = collections.defaultdict(dict)
for prefix, bucket in buckets.items():
    for printing, by_finish in bucket.items():
        latest_quotes[prefix[0]][printing] = {
            finish: rows[-1] for finish, rows in by_finish.items() if rows and finish in finishes
        }
for prefix, quotes in latest_quotes.items():
    (out / ('latest-' + prefix + '.json')).write_text(json.dumps(quotes, separators=(',', ':')))
