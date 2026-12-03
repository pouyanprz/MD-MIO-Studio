"""Repeatable engine benchmark; run against either checkout with the same fixture."""
import argparse, json, pathlib, sys, tempfile, time, statistics, platform
from contextlib import nullcontext

def measure(fn,n):
    values=[]
    for _ in range(n):
        start=time.perf_counter();fn();values.append((time.perf_counter()-start)*1000)
    return round(statistics.median(values),3)

def main():
    p=argparse.ArgumentParser()
    p.add_argument('--checkout',type=pathlib.Path,default=pathlib.Path(__file__).resolve().parents[1])
    p.add_argument('--source',type=pathlib.Path)
    p.add_argument('--repeats',type=int,default=5)
    a=p.parse_args()
    if a.repeats<1:p.error('repeats must be positive')
    sys.path.insert(0,str(a.checkout.resolve()/'engine'))
    from core import Catalogue
    from bridge import run
    with tempfile.TemporaryDirectory() as d:
        temp=pathlib.Path(d);root=a.source.resolve() if a.source else temp/'fixture'
        if not a.source:
            eq=root/'common/units/equipment';eq.mkdir(parents=True)
            groups=root/'common/equipment_groups';groups.mkdir(parents=True)
            org=root/'common/military_industrial_organization/organizations';org.mkdir(parents=True)
            (eq/'fixture.txt').write_text('equipments = { '+' '.join(f'fixture_eq_{i} = {{ is_archetype = yes type = fixture_type }}' for i in range(1000))+' }',encoding='utf-8')
            (groups/'fixture.txt').write_text(' '.join(f'fixture_group_{i} = {{ equipment_type = {{ '+' '.join(f'fixture_eq_{j}' for j in range(i*10,i*10+10))+' } }' for i in range(100)),encoding='utf-8')
            (org/'fixture.txt').write_text('FIXTURE = { equipment_type = { fixture_group_0 } '+' '.join(f'trait = {{ token = T{i} position = {{ x = {i%10} y = {i//10} }} }}' for i in range(200))+' }',encoding='utf-8')
        cache=temp/'catalogue.json'
        cold=measure(lambda:Catalogue().scan(root,cache_path=cache,full=True),a.repeats)
        warm=measure(lambda:Catalogue().scan(root,cache_path=cache),a.repeats)
        cat=Catalogue();summary=cat.scan(root,cache_path=cache)
        start=time.perf_counter();first=run({'op':'scope_catalogue'},cat);first_ms=round((time.perf_counter()-start)*1000,3)
        repeated=measure(lambda:run({'op':'scope_catalogue'},cat),a.repeats)
        chosen=next(iter(cat.org),None)
        inspect_ms=None
        if chosen:
            source=cat.org[chosen]['text']
            inspect_ms=measure(lambda:run({'op':'inspect','organization':chosen,'text':source},cat),a.repeats)
        print(json.dumps({'python':platform.python_version(),'platform':platform.platform(),'fixture':'real source' if a.source else 'synthetic 1000 equipment / 100 groups / 200 traits','repeats':a.repeats,'indexed_equipment':summary['equipment'],'groups':summary['groups'],'scope_rows':len(first['rows']),'cold_scan_median_ms':cold,'cached_scan_median_ms':warm,'first_scope_ms':first_ms,'repeat_scope_median_ms':repeated,'inspect_median_ms':inspect_ms},indent=2))
if __name__=='__main__':main()
