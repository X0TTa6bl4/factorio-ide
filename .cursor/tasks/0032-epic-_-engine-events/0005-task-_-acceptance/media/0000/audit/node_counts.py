"""Read the Node lcov file from the coordinator, separately from Worker CDP."""
from pathlib import Path
from collections import Counter
import sys, json, re
a=Path(__file__).resolve().parent
root=a.parents[6]
src=Path(sys.argv[1])
files=sorted(str(p.relative_to(root)) for p in (root/"src/engine").rglob("*") if p.suffix in (".mjs",".js"))
files.append("src/application/event-worker.js")
sections={}
for record in src.read_text().split("end_of_record"):
    r=[row for row in record.strip().splitlines() if ":" in row]
    if not r:continue
    paths=[p[3:].removeprefix("/workspace/") for p in r if p.startswith("SF:")]
    if len(paths)==1 and paths[0] in files:
        assert paths[0] not in sections
        sections[paths[0]]=r
metrics=["path\tlinesHit\tlinesTotal\tfunctionsHit\tfunctionsTotal\tbranchesHit\tbranchesTotal"]
missing=["path\tmetric\tline\tidentifier\treason\tsource"]
totals=Counter()
for file in files:
    rows=sections.get(file,[])
    code=(root/file).read_text().splitlines()
    if not rows:
        metrics.append(file+"\tNO DATA")
        missing.append(file+"\tfile\t—\t—\tФайл отсутствует в c8\t—")
        continue
    fields={s.split(":")[0]:s.split(":",1)[-1] for s in rows}
    index={}
    lines=[]
    for row in rows:
        key,data=row.split(":",1)
        if key=="FN":
            pos,name=data.split(",",1)
            index.setdefault(name,[]).append(pos)
        elif key=="FNDA":
            hits,name=data.split(",",1)
            lines.append(("FN",int(index[name].pop(0)),name,int(hits)))
        elif key=="DA":
            pos,hits,*_=data.split(",")
            lines.append(("L",int(pos),"—",int(hits)))
        elif key=="BRDA":
            pos,block,branch,hits=data.split(",")
            lines.append(("BR",int(pos),block+"."+branch,0 if hits=="-" else int(hits)))
    counts=[]
    for k in ["L","FN","BR"]:
        all_hits=[v for t,_,_,v in lines if t==k]
        hit=sum(h>0 for h in all_hits)
        count=len(all_hits)
        assert (hit,count)==(int(fields[k+"H"]),int(fields[k+"F"])),(file,k,hit,count)
        totals[k+"H"]+=hit
        totals[k+"F"]+=count
        counts.extend([hit,count])
    metrics.append("\t".join(map(str,[file,*counts])))
    for k,pos,identifier,hits in lines:
        if hits:continue
        snippet=code[pos-1].strip() if pos<=len(code) else ""
        stem=Path(file).stem
        why={
            "arithmetic":"Граничный случай степени или неподдержанная операция, см. условие в source",
            "decider":"Вариант метасигнала, логики или конфликт развёрнутых выходов не отмечен c8",
            "selector":"Ветка проверки направления, выбора качества или сравнения сигналов не отмечена c8",
            "validation":"Отдельный отказ проверки структуры, дескриптора или канала, см. условие в source",
            "event-worker":"DedicatedWorker второго origin. Node не запускает модуль. FN и BR на строке 1 синтетические",
            "event-turn":"Открытие порта и транзакции Event исполняются в браузерном Worker",
            "event-runtime":"Модуль загружен в Node, подготовка и обработка выполняются только у гостя",
            "event-context":"Контекст работает при вызове нативных тел в отдельном EventWorker",
            "event-data":"Обмен снимками, полями и почтой запускается в браузерных Worker",
            "random":"drawRandom используется в Selector. Нулевой счётчик функции в итоговом c8, точная причина не установлена",
            "simulation":"Расширенный путь команды с портом или подтверждением решения выполняется в Worker",
            "networks":"Вклады и поля Event появляются при исполнении с портом в Worker",
            "event-program":"Отдельное условие отклонения Program, см. source. BRDA без точного диапазона не определяет сторону условия",
            "circuit":"Защитная проверка описания Circuit, см. source. Для BRDA не указан точный диапазон",
        }.get(stem,"Нет наблюдаемого попадания Node")
        if stem=="decider" and pos in (66,67,68):why="Отклонение двух Each с разными масками не отмечено c8"
        if stem=="selector" and pos==92:why="Сравнение совпадающих ключей. Каналы перед сортировкой уже объединены по ключу"
        if stem=="event-program":
            if pos in [18,19,20,21,22,29,30,31,66,67]:why="Нулевой счётчик при функциональной проверке диапазонов EP-09. В LCOV нет привязки к тесту"
            if pos in [56,88,90,98,99,112,113,121,129,153,167,172,173,174,179,180,184]:why="Условие из EP-04–08. LCOV не подтверждает этот диапазон, сведения только о поведении теста"
            if pos in [168,175,176,177]:why="Одностороннее отсутствие выхода при наличии явного out отдельно в EP-05 не задавалось"
            if pos==49:why="Привязки EP используют префиксы r и g, в том числе при проверке чужого цвета"
        if stem=="circuit":
            if pos<=106:why="Отдельная проверка профиля или данных каталога. Станция использует реальные Facts"
            if pos in [350,192,196]:why="Проверка схемы Event. Поведение в EP не даёт точных попаданий по ветвям LCOV"
            if pos in [387,388]:why="Проверялись доменные отказы, произвольное внешнее исключение не подставлялось"
            if pos>=418:why="Параметры истории и реального исполнителя проверяются при открытии в браузерном Worker"
        if stem=="networks" and pos in (49,156,178,192):why="Отдельный защитный выход при ошибке схемы или канала не отмечен c8"
        if stem=="simulation":
            if pos in (7,8,9):why="Вход stepSimulation из SimulationWorker не измерен Node"
            if pos in (124,131):why="Проверка неверной базы либо внутренней ошибки получения вкладов, без отдельного счётчика срабатывания"
        missing.append("\t".join(map(str,[file,k,pos,identifier,why,snippet.replace("\t"," ")])))
    print(file,counts)
print(totals)
for name,records in [("node-files.tsv",metrics),("node-gaps.tsv",missing)]:
    (a/name).write_text("\n".join(records)+"\n")
