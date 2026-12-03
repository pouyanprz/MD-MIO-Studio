"""Read-only release-candidate audit of a local Millennium Dawn source snapshot."""
import argparse, hashlib, json, pathlib, sys, tempfile
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from bridge import run

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('source',type=pathlib.Path)
    p.add_argument('--game-root',type=pathlib.Path)
    a=p.parse_args()
    root=a.source.resolve()
    with tempfile.TemporaryDirectory() as d:
        cache=pathlib.Path(d)/'cache.json'
        cat=Catalogue();cold=cat.scan(root,a.game_root,cache_path=cache)
        if not cat.org or not cat.equipment or not cat.groups:
            p.error('Missing indexed organizations, equipment or equipment groups; supply complete MD source.')
        warm=Catalogue();second=warm.scan(root,a.game_root,cache_path=cache)
        fields=('org','equipment','equipment_meta','groups','categories','icons','icon_paths','mods','samples','loc','loc_files','loc_sources','mio_icons','errors')
        for field in fields:
            if getattr(cat,field)!=getattr(warm,field):raise RuntimeError('Cache mismatch: '+field)
        if second['parsed_inputs']!=0 or cold['fingerprint']!=second['fingerprint']:
            raise RuntimeError('Warm scan differs from cold scan')
        first=run({'op':'scope_catalogue'},warm)
        if first!=run({'op':'scope_catalogue'},warm):raise RuntimeError('Scope snapshot mismatch')
        representatives={}
        for prefix in ('PER_','USA_','SOV_'):
            choices=sorted(k for k in warm.org if k.upper().startswith(prefix))
            if not choices:
                representatives[prefix]={'status':'no matching indexed organization'}
                continue
            k=choices[0];source=warm.org[k]['text']
            info=run({'op':'inspect','organization':k,'text':source},warm)
            representatives[prefix]={'organization':k,'traits':len(info['traits']),'warnings':info['warnings'],'errors':info['errors']}
        audit=run({'op':'diagnostic_audit'},warm)
        print(json.dumps({'cold_scan':cold,'warm_scan':second,'scope_rows':len(first['rows']),'representatives':representatives,'audit_counts':audit['counts'],'audit_organizations':audit['indexed'],'note':'Read-only indexed source validation, not live VS Code or HOI4 runtime certification.'},ensure_ascii=False,indent=2))
if __name__=='__main__':main()
