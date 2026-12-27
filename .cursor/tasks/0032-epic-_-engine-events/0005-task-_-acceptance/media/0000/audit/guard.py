"""Reconcile captured Guard observations without running a browser."""
from pathlib import Path
import json, collections, itertools
base=Path(__file__).parent
rows=["source\tguestLine\tdecisionLine\tpublicationLine\texpiryLine\ttransition\trequestId\tdecision\tguest\tguestCount\tguestSeen\tguestCalls\tO.A\tO.B\tG.C\tqueueN\texpires\tremaining\trunId\tstepId"]
counts=["source\tconstructors\tfirstBatchMain\tfirstBatchEvaluations\tfirstBatchCommits\tdiscards\tterminal\textraStep\tackTotal\tlastObserved\tattempt\tseed"]
ids=["Sender","Receiver","Guard"]
for case,route,mode in itertools.product(["EF-01","EF-02"],["direct","worker"],["atomic","cooperative"]):
    path=base/"guard01"/f"{case}-{route}-{mode}.jsonl"
    data=[json.loads(s) for s in path.read_text().splitlines()]
    setup=data[0]["setup"]
    assert [setup[k] for k in ["testName","route","mode","browserProfile"]]==[case,route,mode,"production"]
    lines=collections.defaultdict(list)
    for i,row in enumerate(data[1:],2):
        lines[row["tag"]].append((i,row["entry"]))
    bad=case=="EF-01"
    end=74 if bad else 75
    last=74 if bad else 76
    source=str(path.relative_to(base))
    pubs=lines["ef-publication"]
    assert len(pubs)==len(lines["ef-expiry"])==last
    run,seed=pubs[0][1]["runId"],pubs[0][1]["seed"]
    calls=[entry for _,entry in lines["ef-event-call"]]
    assert all(entry["seed"]==seed for entry in calls)
    assert [(e["deviceId"],e["phase"],e["tick"]) for e in calls]==[(d,"constructor",0) for d in ids]+[
        (d,"step",t) for t in range(75 if bad else 76) for d in ids]
    guest=lines["ef-guest-result"]
    sent=[e for _,e in lines["ef-wire-send"] if e["packet"]["kind"]=="request"]
    acks=[e for _,e in lines["ef-wire-send"] if e["packet"]["kind"]=="ack"]
    assert len({e["attempt"] for e in sent+acks})==1
    assert len(guest)==len(sent)==len(acks)==len(lines["ef-mediator-reply"])==len(lines["ef-wire-receive"])==2*(75 if bad else 76)
    assert len({e["packet"]["requestId"] for e in sent})==len(sent)
    assert len({e["packet"]["operationId"] for e in sent})==len(sent)
    for i,(_,g) in enumerate(guest):
        m=lines["ef-mediator-reply"][i][1]
        w=lines["ef-wire-receive"][i][1]["packet"]
        assert g["result"]==m["result"]==w["result"]
        for key in ["projectId","sessionId","protocol","epoch","lane","generation","seq","requestId","op"]:
            assert len({p[key] for p in [sent[i]["packet"],g["packet"],m,w,acks[i]["packet"]]})==1
        assert sent[i]["packet"]["operationId"]==g["packet"]["operationId"]
    primary=lines["rpc-step"][0][1]["value"]
    assert (primary["tick"],primary["version"],primary["completed"],primary["runId"])==(end,end,end,run)
    assert primary["stop"]==("error" if bad else "done")
    observed=[e for _,e in lines["rpc-observe"]]
    assert [e["tick"] for e in observed]==([0,74] if bad else [0,75,76])
    for e in observed[1:]:
        assert e["queue"]==pubs[e["tick"]-1][1]["queue"]
    for i in range(len(guest)//2):
        t=i+1
        gi,g=guest[2*i]
        di,d=guest[2*i+1]
        turn=g["packet"]["payload"]["turn"]
        assert g["packet"]["op"]=="evaluate" and (turn["tick"],turn["runId"])==(i,run)
        assert turn==d["packet"]["payload"]["turn"]
        assert d["result"]=={"ok":True,"value":None}
        decision=d["packet"]["op"]
        if bad and t==75:
            assert decision=="discard" and g["result"]["ok"] is False
            error=g["result"]["error"]
            assert (error["code"],error["tick"],error["deviceId"])==("script-error",75,"Guard")
            assert primary["fault"]["code"]==error["code"]
            row=[source,gi,di,"—","—",t,g["packet"]["requestId"],decision,error["code"]]+["—"]*9
        else:
            assert decision=="commit" and d["packet"]["payload"]["newVersion"]==t
            assert g["result"]["ok"]
            pi,p=pubs[i]
            ei,expires=lines["ef-expiry"][i]
            assert (p["tick"],p["version"],p["runId"],p["seed"])==(t,t,run,seed)
            assert expires==([75] if 73<=t<=75 else [])
            assert p["queue"]==[{"from":{"deviceId":"Sender"},"to":{"deviceId":"Receiver"},"sentTick":i,
                "deliveryTick":t,"sequence":0,"type":"n","data":{"n":t}}]
            changes=g["result"]["value"]["changes"]
            for change in changes:
                index=ids.index(change["state"]["deviceId"])
                assert change["state"]["fields"]==p["states"][index]["fields"]
            assert changes[0]["messages"]==p["queue"]
            if t<73: continue
            count,seen,guard=[s["state"]["fields"] for s in changes]
            abc=[next((v["constant"] for v in p["totals"][net] if v["signal"]["name"]=="signal-"+letter),0)
                 for net,letter in [(0,"A"),(0,"B"),(1,"C")]]
            assert abc==[t,{73:100,74:100,75:9,76:0}[t],2*i]
            values=[count["box"]["count"],seen["seen"],guard["calls"]]
            assert values==[t,i,t]
            row=[source,gi,di,pi,ei,t,g["packet"]["requestId"],decision,"ok",*values,*abc,
                p["queue"][0]["data"]["n"],expires[0] if expires else "—",expires[0]-t if expires else "—"]
        assert len(row)==18
        rows.append("\t".join(map(str,row+[run,turn["stepId"]])))
    counts.append("\t".join(map(str,[source,3,len(calls[3:228]),len(guest[:150:2]),
        sum(g["packet"]["op"]=="commit" for _,g in guest[:150]),sum(g["packet"]["op"]=="discard" for _,g in guest),
        end,int(not bad),len(acks),observed[-1]["tick"],sent[0]["attempt"],seed])))
for name,data in [("guard-boundaries.tsv",rows),("guard-runs.tsv",counts)]:
    (base/name).write_text("\n".join(data)+"\n")
print(len(counts)-1,"runs,",len(rows)-1,"boundary/decision records")
