import sys,pathlib,unittest,os
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue,parse,children
from bridge import run
from edit060 import replace_field
class FormattingTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.cat=Catalogue();cls.cat.scan(os.environ['MD_TEST_SOURCE']);cls.icon=next(iter(cls.cat.mio_icons & cls.cat.icons.keys()));cls.equip=next(iter(cls.cat.equipment));cls.mod=next(k.split(':')[1] for k in cls.cat.mods if k.startswith('organization_modifier:'))
  cls.raw=f'''trait = {{
\t\ttoken = A
\t\tname = A
\t\ticon = {cls.icon}

\t\tposition = {{ x = 7 y = 1 }}

\t\tlimit_to_equipment_type = {{
\t\t\t{cls.equip}
\t\t}}

\t\ton_complete = {{ expenditure_for_mio_upgrade = yes }}

\t\tai_will_do = {{
\t\t\tbase = 10
\t\t\tmodifier = {{
\t\t\t\tfactor = 0
\t\t\t\tcheck_variable = {{ FROM.interest_rate > 8 }}
\t\t\t}}
\t\t}}
\t}}'''
  cls.text=f'ORG = {{\n\tallowed = {{ always = yes }}\n\tequipment_type = {{ {cls.equip} }}\n\t'+cls.raw+'\n}\n# untouched\n'
 def req(self,op,**kw):return run({'op':op,'text':kw.pop('text',self.text),'organization':'ORG',**kw},self.cat)
 def test_create_order_copy(self):
  r=self.req('create',trait='A',mode='child',token='ORG_NEW',x=7,y=2,inherit_icon=True,inherit_equipment=True,inherit_on_complete=True,inherit_ai=True)
  raw=self.req('inspect',text=r['text'])['traits'][-1]['raw']
  self.assertEqual(raw,self.raw.replace('token = A','token = ORG_NEW').replace('name = A','name = ORG_NEW').replace('position = { x = 7 y = 1 }','all_parents = {\n\t\t\tA\n\t\t}\n\n\t\tposition = { x = 7 y = 2 }'))
  self.assertIn(self.raw,r['text']);self.assertTrue(r['text'].endswith('# untouched\n'))
 def test_new_modifier_order(self):
  r=self.req('modifier',trait='A',action='add',block='organization_modifier',key=self.mod,value='1');raw=self.req('inspect',text=r['text'])['traits'][0]['raw'];insert=f'\t\torganization_modifier = {{\n\t\t\t{self.mod} = 1\n\t\t}}\n\n';self.assertEqual(raw,self.raw.replace('\t\ton_complete',insert+'\t\ton_complete'))
 def test_icon_spacing(self):
  raw=self.raw.replace(f'\t\ticon = {self.icon}\n','');self.assertEqual(replace_field(raw,'icon',self.icon),self.raw)
 def test_copy_optional(self):
  r=self.req('create',trait='A',mode='child',token='ORG_NEW',x=7,y=2);raw=self.req('inspect',text=r['text'])['traits'][-1]['raw'];self.assertNotIn('on_complete',raw);self.assertNotIn('ai_will_do',raw);self.assertNotIn('icon =',raw)
 def test_crlf_and_comment(self):
  raw=self.raw.replace('\t\ton_complete','\t\t# comment on effect\n\t\ton_complete').replace('\n','\r\n');new=replace_field(raw,'organization_modifier','{\n\t\t\t'+self.mod+' = 1\n\t\t}');self.assertEqual(new.replace('\t\torganization_modifier = {\r\n\t\t\t'+self.mod+' = 1\r\n\t\t}\r\n\r\n',''),raw);self.assertNotIn('\n',new.replace('\r\n',''))
if __name__=='__main__':unittest.main()
