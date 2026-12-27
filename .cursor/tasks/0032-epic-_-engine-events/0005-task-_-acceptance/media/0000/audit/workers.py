"""Read the 4 EV-07 captures. Counts cover only the captured portion of each target."""
from pathlib import Path
from bisect import bisect_right
import hashlib, json, itertools
base=Path(__file__).resolve().parent
root=base.parents[6]
paths=sorted(str(p.relative_to(root)) for p in (root/"src/engine").rglob("*") if p.suffix in (".js",".mjs"))
worker="src/application/event-worker.js"
assert len(paths)==14
stats=["source\trole\tfile\tsha256Loaded\tlinesInRanges\tzeroOnlyLines\toutsideRanges\tfunctionsPositive/total\tblocksPositive/total"]
ranges=["source\trole\tfile\ttype\tfunction\tstart:end UTF16\tlines\tcount\tzeroReason"]
mail=["source\trunId\treadTick\tqueued\tinbox\tgetAll\tgetNew\tgetLast"]
def compact(numbers):
    parts=[]
    for _,g in itertools.groupby(enumerate(sorted(numbers)),lambda pair:pair[1]-pair[0]):
        seg=[v for k,v in g]
        parts.append(str(seg[0]) if len(seg)==1 else f"{seg[0]}-{seg[-1]}")
    return ",".join(parts) or "—"

def reasons(file,line,name):
    if file=="simulation":
        if line==76:return "Нет изменения вкладов при той же сумме"
        if line in (49,79):return "На станции нет активных вычислителей обычных устройств и их зависимых входов"
        if line in (93,94,95,96,97):return "У прямого API нет внешнего подтверждения SimulationWorker"
        if line>=124:return "Запрошена текущая версия, без неверной базы и дельты предыдущей версии"
        return "Семь штатных одиночных шагов с Event, без прерывания, потери, неверной команды или параллельного запуска"
    if file=="event-turn":
        if line in (76,98,104,106,107,109,113,116,175,223,230,231,232,238):
            return "Один корректный set(A,11), без импульсов, удаления, clear, нарушений прав и неверных значений"
        if line<168:return "Корректные адреса и состав changes, одна последовательная доставка на t=5"
        return "Фиксация успешна, нет отмены, потери исполнителя или отказа до решения"
    if file=="event-context":
        if name in ("random","randomInt","read","pulse","clear","key","public"):
            return "Тело станции не вызывает этот метод"
        return "У станции разрешённые адреса, запись set с числом, явное data и доступные поля, ошибок и pulse нет"
    if file=="event-runtime":return "Открытый прогон, актуальная база и turn, все вызовы main и commit успешны"
    if file=="event-data" and line==93:return "Один пакет M, сортировка не вызывает сравнение пары"
    if file=="event-data":return "Корректные снимки, сообщения и метки, без повреждения структуры, повторов и конфликтов"
    if file=="networks":return "Читается существующий Receiver с полями без исходящих вкладов"
    if file in ("validation","circuit"):return "Известные непустые ID станции и корректные сигналы"
    return "Данный путь не вызван на семи штатных шагах EV-07"

def table(row):return "\t".join(map(str,row))
def ratio(values):
    return f"{sum(v>0 for v in values)}/{len(values)}" if values else "—"
for route,mode in itertools.product(["direct","worker"],["atomic","cooperative"]):
    filename=f"v801/EV-07-{route}-{mode}.json"
    x=json.loads((base/filename).read_text())
    s=x["setup"]
    assert [s["route"],s["mode"],s["browserProfile"],s["observed"]]==[route,mode,"production",False]
    o=x["outcome"]
    message={"from":{"deviceId":"sender"},"to":{"deviceId":"receiver"},"sentTick":4,"deliveryTick":5,
             "sequence":0,"type":"sample","data":{"value":10}}
    assert len(o["boundaries"])==8 and len(o["readings"])==len(o["inbox"])==7
    for i,pair in enumerate(o["readings"]):
        batch=[message] if i==5 else []
        snap=o["boundaries"][i]
        assert snap["tick"]==i and snap["queue"]==batch and o["inbox"][i]=={"tick":i,"messages":batch}
        assert pair==[{"all":batch,"new":message if i==5 else None,"last":message if i>=5 else None}]*2
        mail.append(table([filename,snap["runId"],i,len(batch),len(o["inbox"][i]["messages"]),
                           len(pair[0]["all"]),bool(pair[0]["new"]),bool(pair[0]["last"])]))
    assert len(x["targets"])==2
    for role,target in zip(["owner","guest"],x["targets"]):
        assert sorted(f["file"] for f in target["files"])==sorted(paths+([worker] if role=="guest" else []))
        for f in sorted(target["files"],key=lambda v:v["file"]):
            path=f["file"]
            local=(root/path).read_text()
            src=f.get("loadedSource",local)
            assert hashlib.sha256(local.encode()).hexdigest()==f["localHash"]
            assert hashlib.sha256(src.encode()).hexdigest()==f["loadedHash"]
            inserted=src!=local
            lines=src.splitlines(keepends=True)
            if inserted:
                assert path.endswith("/simulation.js") and role=="owner"
                assert "ev-owner-boundary" in "".join(lines[123:130]) and "".join(lines[:123]+lines[130:])==local
            def original(i):
                if not inserted or i<=123:return i
                return i-7 if i>=131 else None
            starts=[0]
            for line in lines:starts.append(starts[-1]+len(line.encode("utf-16-le"))//2)
            # V8 offsets are UTF-16 code units. A function envelope with no finer
            # counters is not evidence that every branch in it ran.
            parts=[]
            counts={"function":[],"block":[]}
            for fn in f.get("functions",[]):
                for index,r in enumerate(fn["ranges"]):
                    a,b,hits=r["startOffset"],r["endOffset"],r["count"]
                    assert 0<=a<b<=starts[-1]
                    first,last=bisect_right(starts,a),bisect_right(starts,b-1)
                    fragments={original(i) for i in range(first,last+1)}-{None}
                    if not fragments:continue
                    kind="block" if index else "function"
                    counts[kind].append(hits)
                    name=fn["functionName"] or "(anonymous)"
                    why=reasons(Path(path).stem,min(fragments),name) if not hits else "—"
                    ranges.append(table([filename,role,path,kind,name,f"{a}:{b}",compact(fragments),hits,why]))
                    parts.append((a,b,hits))
            any_range=set()
            positive=set()
            for i,line in enumerate(lines,1):
                n=original(i)
                if n is None:continue
                lo,hi=starts[i-1],starts[i]
                clipped=[r for r in parts if r[0]<hi and r[1]>lo]
                if not clipped:continue
                any_range.add(n)
                stops=sorted({lo,hi}|{max(a,lo) for a,b,_ in clipped}|{min(b,hi) for a,b,_ in clipped})
                for u,v in zip(stops,stops[1:]):
                    active=[r for r in clipped if r[0]<=u and v<=r[1]]
                    if active and min(active,key=lambda r:r[1]-r[0])[2]>0:positive.add(n)
            outside=set(range(1,len(local.splitlines())+1))-any_range
            stats.append(table([filename,role,path,f["loadedHash"],len(any_range),compact(any_range-positive),
                                compact(outside),ratio(counts["function"]),ratio(counts["block"])]))
for name,data in [("v8-files.tsv",stats),("v8-ranges.tsv",ranges),("ev07.tsv",mail)]:
    (base/name).write_text("\n".join(data)+"\n")
print(len(stats)-1,"script records,",len(ranges)-1,"V8 ranges,",len(mail)-1,"reads")
