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
if __name__=='__main__': unittest.main()
