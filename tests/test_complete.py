import sys,pathlib,unittest,os,tempfile
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from bridge import run
from edit060 import patch_loc, localized_entries
class CompleteTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.cat=Catalogue();cls.cat.scan(os.environ['MD_TEST_SOURCE']);cls.icon=next(iter(cls.cat.mio_icons & cls.cat.icons.keys()));cls.equip=next(iter(cls.cat.equipment));cls.block,cls.mod=next(iter(cls.cat.mods)).split(':',1)
  cls.text=f'''# outside\nORG = {{ allowed = {{ always = yes }} equipment_type = {{ {cls.equip} }}\n trait = {{ token = A name = A position = {{ x = 1 y = 0 }} # retained\n {cls.block} = {{ {cls.mod} = 0.05 }} }}\n trait = {{ token = B name = B position = {{ x = 2 y = 0 }} all_parents = {{ A }} }}\n}}\n# tail\n'''
 def req(self,op,**kw):return run({'op':op,'text':kw.pop('text',self.text),'organization':'ORG',**kw},self.cat)
 def test_create_child_and_duplicate(self):
  r=self.req('create',trait='A',mode='child',token='ORG_NEW',x=1,y=1);self.assertEqual(r['selected'],'ORG_NEW');t=self.req('inspect',text=r['text'])['traits'][-1];self.assertEqual(t['parents'],['A']);self.assertEqual(t['name'],'ORG_NEW');self.assertIn('# retained',r['text']);self.assertTrue(r['text'].endswith('# tail\n'))
  r=self.req('create',trait='A',mode='duplicate',token='ORG_COPY',x=3,y=0);t=self.req('inspect',text=r['text'])['traits'][-1];self.assertEqual(t['bonuses'][self.block][self.mod],'0.05');self.assertEqual(t['id'],'ORG_COPY')
 def test_collision_token(self):
  for token,x,y in [('A',3,0),('ORG_NEW',2,0),('bad token',3,0)]:
   with self.assertRaises(ValueError):self.req('create',mode='new',token=token,x=x,y=y)
 def test_delete(self):
  with self.assertRaisesRegex(ValueError,'referenced'):self.req('delete',trait='A')
  r=self.req('delete',trait='B');self.assertEqual([x['id'] for x in self.req('inspect',text=r['text'])['traits']],['A'])
 def test_icon_equipment(self):
  r=self.req('icon',trait='A',icon=self.icon);self.assertEqual(self.req('inspect',text=r['text'])['traits'][0]['icon'],self.icon)
  with self.assertRaises(ValueError):self.req('icon',trait='A',icon='NOT_REAL')
  r=self.req('equipment',trait='A',ids=[self.equip]);self.assertEqual(self.req('inspect',text=r['text'])['traits'][0]['scope'],[self.equip]);r=self.req('equipment',text=r['text'],trait='A',ids=[]);self.assertFalse(self.req('inspect',text=r['text'])['traits'][0]['scope'])
 def test_modifier(self):
  r=self.req('modifier',trait='A',action='remove',block=self.block,key=self.mod);self.assertNotIn(self.mod,self.req('inspect',text=r['text'])['traits'][0]['bonuses'].get(self.block,{}));r=self.req('modifier',text=r['text'],trait='A',action='add',block=self.block,key=self.mod,value='0.03');self.assertEqual(self.req('inspect',text=r['text'])['traits'][0]['bonuses'][self.block][self.mod],'0.03')
  with self.assertRaises(ValueError):self.req('modifier',trait='A',action='add',block=self.block,key='fake_mod',value='0.5')
 def test_loc(self):
  txt='\ufeffl_english:\r\n A:0 "IrAn-140" # keep\r\n Z:0 "Other"\r\n';r=patch_loc(txt,{'A':'Iran-140','A_desc':'Line 1\n"quoted"'});self.assertIn(' A:0 "Iran-140" # keep\r\n',r);self.assertIn(' Z:0 "Other"\r\n',r);self.assertTrue(r.startswith('\ufeff'));self.assertEqual(dict(localized_entries(r))['A_desc'],'Line 1\\n\\"quoted\\"');
  with self.assertRaises(ValueError):patch_loc(txt+' A:0 "Duplicate"\r\n',{'A':'x'})
  with self.assertRaises(ValueError):patch_loc('l_french:\n A:0 "a"\n',{'A':'b'})
  cat=Catalogue();run({'op':'loc_sync','path':'localisation/english/test.yml','text':r},cat);self.assertEqual(cat.loc['A'],'Iran-140');self.assertEqual(cat.loc['A_desc'],'Line 1\n"quoted"');self.assertEqual(cat.loc_sources['A'],['localisation/english/test.yml'])
 def test_library(self):
  r=self.req('library',kind='icon',query=self.icon,all=True,offset=0);self.assertTrue(any(x['id']==self.icon for x in r['rows']));self.assertLessEqual(len(r['rows']),36)
  r=self.req('library',kind='equipment');self.assertTrue(any(x['id']==self.equip for x in r['rows']))
  r=self.req('library',kind='modifier',block=self.block,query=self.mod);self.assertTrue(any(x['id']==self.mod for x in r['rows']))
if __name__=='__main__':unittest.main()
