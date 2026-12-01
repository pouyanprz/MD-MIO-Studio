import pathlib,sys,tempfile,unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue,inspect
from bridge import run
from diagnostics090 import report,audit
def codes(result):return {r['code'] for r in result['issues']}
def check(text,cat=None,overrides=None):
    cat=cat or Catalogue()
    return report(text,inspect(text,cat),cat,loc_overrides=overrides)
class Diagnostics090(unittest.TestCase):
 def test_dependency_reachability_and_optional_cycle(self):
    text='''ORG={allowed={always=yes}
    trait={token=A position={x=0 y=0}}
    trait={token=B position={x=0 y=1} any_parent={ A C }}
    trait={token=C position={x=0 y=2} all_parents={ B }}
    }'''
    r=check(text);self.assertNotIn('unreachable',codes(r));self.assertIn('optional_cycle',codes(r));self.assertEqual(r['counts']['error'],0)
    r=check(text.replace('any_parent={ A C }','all_parents={ C }'));self.assertEqual(sum(a['code']=='unreachable' for a in r['issues']),2)
 def test_issues_and_partial_catalogue(self):
    text='''ORG={allowed={always=yes} equipment_type={KNOWN}
    trait={token=A name=LOC position={x=0 y=0} all_parents={B} mutually_exclusive={B}
    organization_modifier={custom_modifier_tooltip=TOOLTIP military_industrial_organization_task_capacity=1.5}}
    trait={token=B position={x=0 y=0} relative_position_id=MISSING}
    trait={token=C position={x=1 y=0} any_parent={ABSENT}}
    }'''
    cat=Catalogue();cat.equipment={'KNOWN':'fixture'};cat.mods={'organization_modifier:custom_modifier_tooltip':'fixture','organization_modifier:military_industrial_organization_task_capacity':'fixture'}
    cat.loc_files={'localisation/x.yml':{'TOOLTIP':'Good','LOC':'Good'}};cat.loc={'TOOLTIP':'Good','LOC':'Good'};cat.loc_sources={'TOOLTIP':['localisation/x.yml'],'LOC':['localisation/x.yml']}
    r=check(text,cat)
    for k in ('parent_exclusion','asymmetric_exclusion','relative_missing','missing_dependency','position_collision','modifier_integer'):self.assertIn(k,codes(r))
    self.assertFalse(any(a['code']=='modifier_value' and 'custom_modifier_tooltip' in a['message'] for a in r['issues']))
    self.assertIn('loc_unindexed',codes(check(text)))
    self.assertNotIn('loc_unverified',codes(check(text)))
    partial=check(text.replace('allowed={always=yes}','include=ABSENT allowed={always=yes}'),cat)
    self.assertEqual(partial['counts']['error'],0);self.assertIn('include_unverified',codes(partial))
 def test_localization_draft_and_prefix(self):
    cat=Catalogue();cat.loc_files={'localisation/a.yml':{'USA_ORG':'US org','OTHER':'Other'}};cat.loc={'USA_ORG':'US org','OTHER':'Other'};cat.loc_sources={k:['localisation/a.yml'] for k in cat.loc}
    text='ORG={allowed={always=yes} trait={token=A name=NEW position={x=0 y=0}}}'
    self.assertIn('loc_unverified',codes(check(text,cat)))
    r=check(text,cat,{'localisation/a.yml':'l_english:\n USA_ORG:0 "US org"\n NEW:0 "Draft name"'})
    self.assertNotIn('loc_unverified',codes(r));self.assertNotIn('NEW',cat.loc)
 def test_audit_current_override_and_invalid_file(self):
    cat=Catalogue();cat.org={'OLD':{'source':'common/military_industrial_organization/organizations/a.txt','text':'OLD={allowed={always=yes}}','tokens':set()},'BASE':{'source':'common/military_industrial_organization/organizations/b.txt','text':'BASE={allowed={always=yes}}','tokens':set()}}
    source='common/military_industrial_organization/organizations/a.txt'
    r=audit(cat,source,'NEW={allowed={always=yes}}');self.assertEqual({a['organization'] for a in r['organizations']},{'BASE','NEW'});self.assertIn('OLD',cat.org);self.assertEqual(r['indexed'],2)
    invalid=audit(cat,source,'NEW={');self.assertEqual(invalid['catalogueIssues'][0]['code'],'parse')
    dup=audit(cat,source,'BASE={} BASE={}');self.assertEqual(dup['catalogueIssues'][0]['code'],'duplicate_organization')
 def test_bridge_and_missing_texture(self):
    cat=Catalogue();cat.icons={'GFX_fixture':'interface/test.gfx'};cat.icon_paths={'GFX_fixture':'gfx/test.dds'}
    text='ORG={allowed={always=yes} trait={token=A icon=GFX_fixture position={x=0 y=0}}}'
    info=run({'op':'inspect','organization':'ORG','text':text},cat)
    self.assertIn('texture_unverified',codes(info['diagnostics']))
    result=run({'op':'diagnostic_audit','source':'a.txt','text':text},cat);self.assertEqual(result['indexed'],1)
if __name__=='__main__':unittest.main()
