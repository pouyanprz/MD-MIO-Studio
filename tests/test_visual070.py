import sys,pathlib,unittest,os,tempfile,base64
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from bridge import run
from edit060 import patch_loc

class VisualUpdate(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.cat=Catalogue();cls.cat.scan(os.environ['MD_TEST_SOURCE']);cls.icon=next(iter(cls.cat.mio_icons & cls.cat.icons.keys()));cls.equip=next(iter(cls.cat.equipment));cls.mods=list(cls.cat.mods)[:2]
  cls.text=f'ORG = {{ allowed = {{ always = yes }} equipment_type = {{ {cls.equip} }} trait = {{ token = A name = A icon = {cls.icon} position = {{ x = 1 y = 0 }} limit_to_equipment_type = {{ {cls.equip} }} }} trait = {{ token = B name = B position = {{ x = 2 y = 0 }} }} }}'
 def req(self,op,**kw):return run({'op':op,'text':kw.pop('text',self.text),'organization':'ORG',**kw},self.cat)
 def test_batch_and_invalid(self):
  items=[{'block':k.split(':')[0],'key':k.split(':')[1],'value':'0.07'} for k in self.mods];r=self.req('modifier_batch',trait='A',items=items);t=self.req('inspect',text=r['text'])['traits'][0];self.assertTrue(all(t['bonuses'][m['block']][m['key']]=='0.07' for m in items));self.assertNotEqual(r['text'],self.text)
  with self.assertRaises(ValueError):self.req('modifier_batch',trait='A',items=items+[{'block':'equipment_bonus','key':'fake_modifier','value':'0.1'}])
 def test_parent_defaults(self):
  r=self.req('create',trait='A',mode='child',token='ORG_NEW',x=1,y=1,inherit_icon=True,inherit_equipment=True);t=self.req('inspect',text=r['text'])['traits'][-1];self.assertEqual(t['icon'],self.icon);self.assertEqual(t['scope'],[self.equip]);self.assertEqual(t['parents'],['A'])
 def test_anchor_bom_crlf(self):
  original='\ufeffl_english:\r\n A:0 "Parent" # keep\r\n A_desc:0 "Description"\r\n # unrelated\r\n Z:0 "Other"\r\n';r=patch_loc(original,{'B':'Child','B_desc':'Child desc'},'A');self.assertEqual(r.replace(' B:0 "Child"\r\n B_desc:0 "Child desc"\r\n',''),original);self.assertLess(r.index(' B:0'),r.index(' # unrelated'))
 def test_language_filter(self):
  with tempfile.TemporaryDirectory() as d:
   p=pathlib.Path(d)/'localisation';p.mkdir();(p/'mislabeled_english.yml').write_text('l_french:\n F:0 "French"\n');(p/'right.yml').write_text('l_english:\n E:0 "English"\n');c=Catalogue();c.scan(d);self.assertEqual(list(c.loc_files),['localisation/right.yml'])
 def test_connection_conflicts(self):
  r=self.req('dependencies',trait='B',dependencies={'all_parents':['A'],'any_parent':[],'mutually_exclusive':[]});self.assertEqual(self.req('inspect',text=r['text'])['traits'][1]['parents'],['A'])
  with self.assertRaises(ValueError):self.req('dependencies',text=r['text'],trait='A',dependencies={'all_parents':['B'],'any_parent':[],'mutually_exclusive':[]})
  with self.assertRaises(ValueError):self.req('dependencies',text=r['text'],trait='A',dependencies={'all_parents':[],'any_parent':[],'mutually_exclusive':['B']})
 def test_icon_availability(self):
  c=Catalogue()
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d);(root/'interface').mkdir();(root/'gfx').mkdir();(root/'interface/icons.gfx').write_text('spriteTypes = { spriteType = { name = "GFX_mio_trait_icon_test" texturefile = "gfx/test.png" } spriteType = { name = "GFX_mio_trait_icon_missing" texturefile = "gfx/missing.png" } }');(root/'gfx/test.png').write_bytes(base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aH1sAAAAASUVORK5CYII='));c.scan(d);r=run({'op':'library','text':'ORG = { allowed = { always = yes } }','organization':'ORG','kind':'icon','available':True},c);self.assertEqual([x['id'] for x in r['rows']],['GFX_mio_trait_icon_test'])
