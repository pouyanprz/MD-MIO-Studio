import sys, pathlib, unittest, os
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from bridge import run
class BridgeTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.cat=Catalogue(); cls.cat.scan(os.environ['MD_TEST_SOURCE'])
 def test_scan(self):
  self.assertEqual(self.cat.summary()['organizations'],500)
  self.assertEqual(self.cat.errors,[])
 def test_multi_org(self):
  a='PER_hesa_aircraft_manufacturer'; b='PER_panha_tank_manufacturer'; text='# keep me\n'+self.cat.org[a]['text']+'\n# separator\n'+self.cat.org[b]['text']+'\n'
  self.assertEqual(run({'op':'list','text':text},self.cat),[a,b]); info=run({'op':'inspect','text':text,'organization':a},self.cat); self.assertFalse(info['errors']); self.assertTrue(info['traits'])
  t=next(t for t in info['traits'] if not t['editable']);
  with self.assertRaises(ValueError):run({'op':'patch','text':text,'organization':a,'trait':t['id'],'x':99,'y':99},self.cat)
 def test_edit_existing(self):
  id=next(k for k,v in self.cat.org.items() if not 'include =' in v['text'] and 'trait =' in v['text'] and not __import__('core').inspect(v['text'],self.cat)['errors'])
  text='# preserve\n'+self.cat.org[id]['text']+'\n# tail\n'; info=run({'op':'inspect','text':text,'organization':id},self.cat);t=next(t for t in info['traits'] if t['editable'] and not t['initial']); req={'text':text,'organization':id,'trait':t['id']};r=run({'op':'patch',**req,'x':t['ax']+100,'y':t['ay']},self.cat)['text'];self.assertTrue(r.startswith('# preserve\n'));self.assertTrue(r.endswith('\n# tail\n'));self.assertEqual(next(x for x in run({'op':'inspect','text':r,'organization':id},self.cat)['traits'] if x['id']==t['id'])['ax'],t['ax']+100)
  
  with self.assertRaisesRegex(ValueError,'disabled'):run({'op':'suggest',**req},self.cat)
  self.assertIn('totals',run({'op':'balance',**req,'selected':[]},self.cat))
 def test_modifier_value_patch(self):
  from core import inspect
  for id,record in self.cat.org.items():
   info=inspect(record['text'],self.cat)
   if info['errors']:continue
   for t in info['traits']:
    if not t['editable']:continue
    for block,mods in t['bonuses'].items():
     for key,value in mods.items():
      try:float(value)
      except (ValueError,TypeError):continue
      req={'text':record['text'],'organization':id,'trait':t['id']}
      r=run({'op':'patch',**req,'values':[{'block':block,'key':key,'value':'0.123'}]},self.cat)['text']
      after=run({'op':'inspect','text':r,'organization':id},self.cat)
      self.assertEqual(next(x for x in after['traits'] if x['id']==t['id'])['bonuses'][block][key],'0.123')
      return
  self.fail('No numeric editable modifier found')
 def test_icon_and_localization(self):
  import tempfile
  from PIL import Image
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d);(root/'interface').mkdir();(root/'gfx').mkdir();(root/'localisation').mkdir()
   (root/'interface/test.gfx').write_text('spriteTypes = { spriteType = { name = "GFX_test" texturefile = "gfx/test.dds" } }')
   (root/'localisation/test_l_english.yml').write_text('l_english:\n key:0 "Localized name"\n')
   Image.new('RGBA',(16,16),(255,0,0,128)).save(root/'gfx/test.dds')
   cat=Catalogue();cat.scan(root)
   self.assertEqual(cat.icon_preview('GFX_test')['status'],'resolved')
   self.assertEqual(cat.icon_preview('GFX_missing')['status'],'undefined')
   info={'name':'key','traits':[{'name':'key','icon':'GFX_test'}]};cat.decorate(info)
   self.assertEqual(info['traits'][0]['display_name'],'Localized name')
if __name__=='__main__':unittest.main()
