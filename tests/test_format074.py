import pathlib, sys, unittest
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from bridge import run
from edit060 import replace_field, patch_loc

class Formatting074(unittest.TestCase):
    def test_create_gap(self):
        for eol in ('\n','\r\n'):
            for gap in ('','\n','\n\n','\t\n \n'):
                text=('ORG = {\n\ttrait = {\n\t\ttoken = A\n\t\tname = A\n\n\t\tposition = { x = 0 y = 0 }\n\t}\n'+gap+'}\n# untouched\n').replace('\n',eol)
                result=run({'op':'create','text':text,'organization':'ORG','trait':'A','token':'B','mode':'child','x':0,'y':1},Catalogue())['text']
                self.assertIn('\t}'+eol*2+'\ttrait = {',result)
                self.assertTrue(result.endswith(eol+'}'+eol+'# untouched'+eol))
                self.assertIn(text.split(gap.replace('\n',eol)+'}'+eol+'# untouched')[0],result)
                if eol=='\r\n': self.assertNotIn('\n',result.replace('\r\n',''))
    def test_field_gap(self):
        raw='trait = {\n\t\ttoken = A\n\t\tname = A\n\n \n\t\tposition = { x = 0 y = 0 }\n\n\n\t\t# Keep this\n\t\ton_complete = { }\n\t}'
        got=replace_field(raw,'icon','GFX_test')
        self.assertIn('name = A\n\t\ticon = GFX_test\n\n\t\tposition',got)
        got=replace_field(got,'organization_modifier','{\n\t\t\tx = 1\n\t\t}')
        self.assertIn('position = { x = 0 y = 0 }\n\n\t\torganization_modifier',got)
        self.assertIn('\t\t}\n\n\t\t# Keep this\n\t\ton_complete',got)
    def test_trim_legacy_loc(self):
        self.assertEqual(patch_loc('l_english:\n A:0 "Old"\n',{'A':'  New  name  '}),'l_english:\n A:0 "New  name"\n')
    def test_advanced_parent_preserves_groups(self):
        src='''ORG = {
 trait = { token = A name = A position = { x = 0 y = 0 } }
 trait = { token = B name = B position = { x = 1 y = 0 } }
 trait = { token = C name = C position = { x = 2 y = 0 } }
 trait = { token = D name = D position = { x = 3 y = 0 }
  parent = { traits = { A B } num_parents_needed = 1 }
  parent = { traits = { B C } # retain this comment
    num_parents_needed = 1 }
 }
}'''
        cat=Catalogue()
        def edit(text,index,ids,needed,trait='D'):
            return run({'op':'advanced_parent','text':text,'organization':'ORG','trait':trait,'advanced':{'index':index,'tokens':ids,'needed':needed}},cat)['text']
        def rules(text):
            return next(t for t in run({'op':'inspect','text':text,'organization':'ORG'},cat)['traits'] if t['id']=='D')['rules']
        updated=edit(src,1,['A','B','C'],2)
        self.assertIn('parent = { traits = { A B } num_parents_needed = 1 }',updated)
        self.assertIn('# retain this comment',updated)
        self.assertEqual(rules(updated)[1]['needed'],2)
        self.assertEqual(rules(updated)[1]['tokens'],['A','B','C'])
        added=edit(updated,None,['A','C'],2)
        self.assertEqual(len(rules(added)),3)
        removed=edit(added,1,[],0)
        self.assertEqual(len(rules(removed)),2)
        self.assertIn('# retain this comment',removed)
        with self.assertRaises(ValueError):edit(src,None,['D'],1,'A')
        with self.assertRaises(ValueError):edit(src,0,['A','B'],3)
        with self.assertRaises(ValueError):edit(src,None,['A','B'],1)
        exclusive=src.replace('token = A name = A','token = A mutually_exclusive = { B } name = A').replace('token = B name = B','token = B mutually_exclusive = { A } name = B')
        with self.assertRaises(ValueError):edit(exclusive,None,['A','B'],2)
if __name__=='__main__': unittest.main()
