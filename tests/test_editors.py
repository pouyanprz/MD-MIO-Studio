import sys,pathlib,unittest,os
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from bridge import run
class EditorTest(unittest.TestCase):
 @classmethod
 def setUpClass(cls):
  cls.cat=Catalogue();cls.cat.scan(os.environ['MD_TEST_SOURCE'])
  cls.text='''# keep outside\nORG = { allowed = { always = yes }
  tree_header_text = { text = HEADER_KEY x = 1 }
  trait = { token = A position = { x = 1 y = 0 } # keep trait comment
    all_parents = { B # keep parent comment
    } }
  trait = { token = B position = { x = 2 y = 0 } }
  trait = { token = C position = { x = 3 y = 0 } }
}\n# keep tail\n'''
 def req(self,op,**kw):return run({'op':op,'text':kw.pop('text',self.text),'organization':'ORG',**kw},self.cat)
 def test_dependencies(self):
  r=self.req('dependencies',trait='A',dependencies={'all_parents':[],'any_parent':['B'],'mutually_exclusive':['C']})['text'];self.assertIn('# keep parent comment',r);self.assertIn('# keep trait comment',r);self.assertTrue(r.startswith('# keep outside'));self.assertTrue(r.endswith('# keep tail\n'))
  t={x['id']:x for x in self.req('inspect',text=r)['traits']};self.assertEqual(t['A']['rules'][0]['kind'],'any_parent');self.assertEqual(t['A']['exclusive'],['C']);self.assertEqual(t['C']['exclusive'],['A'])
  r=self.req('dependencies',text=r,trait='A',dependencies={'all_parents':[],'any_parent':[],'mutually_exclusive':[]})['text'];t={x['id']:x for x in self.req('inspect',text=r)['traits']};self.assertEqual(t['C']['exclusive'],[]);self.assertEqual(t['A']['rules'],[])
 def test_cycle(self):
  with self.assertRaisesRegex(ValueError,'cycle'):self.req('dependencies',trait='B',dependencies={'all_parents':['A'],'any_parent':[],'mutually_exclusive':[]})
 def test_position(self):
  with self.assertRaisesRegex(ValueError,'occupied'):self.req('patch',trait='A',x=2,y=0)
  with self.assertRaisesRegex(ValueError,'integer'):self.req('patch',trait='A',x=1.5,y=0)
  r=self.req('patch',trait='A',x=5,y=-1)['text'];self.assertIn('x = 5 y = -1',r)
 def test_headers(self):
  r=self.req('header',action='edit',index=0,key='NEW_KEY',x=-2)['text'];self.assertEqual(self.req('inspect',text=r)['headers'][0]['x'],-2)
  r=self.req('header',text=r,action='add',key='SECOND',x=5)['text'];self.assertEqual(len(self.req('inspect',text=r)['headers']),2)
  r=self.req('header',text=r,action='delete',index=0)['text'];self.assertEqual(self.req('inspect',text=r)['headers'][0]['text'],'SECOND')
 def test_real_headers(self):
  from core import inspect
  rec=next(v for v in self.cat.org.values() if 'tree_header_text' in v['text']);self.assertTrue(inspect(rec['text'],self.cat)['headers'])
 def test_relative(self):
  text='ORG = { allowed = { always = yes } trait = { token = A position = { x = 2 y = 3 } } trait = { token = B relative_position_id = A position = { x = 1 y = 0 } } }';r=self.req('patch',text=text,trait='B',x=7,y=4)['text'];t=self.req('inspect',text=r)['traits'][1];self.assertEqual((t['x'],t['y'],t['ax'],t['ay']),(5,1,7,4))
if __name__=='__main__':unittest.main()
