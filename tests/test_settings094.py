import unittest
from core import Catalogue, inspect
from bridge import run

class SettingsTest(unittest.TestCase):
    def setUp(self):
        self.cat=Catalogue()
        self.cat.equipment['eq']='fixture'
        self.cat.categories['CAT_fixture']='fixture'
        self.cat.icons['GFX_fixture']='fixture'
        self.cat.mods['organization_modifier:military_industrial_organization_task_capacity']='fixture'
        self.text='ORG = {\n\tallowed = { always = yes }\n\t# preserve\n\tequipment_type = { eq }\n\ttrait = { token = A position = { x = 0 y = 0 } }\n}\n'
    def edit(self,changes,mode='organization',trait=None):
        return run({'op':'settings_edit','text':self.text,'organization':'ORG','mode':mode,'trait':trait,'changes':changes},self.cat)['text']
    def test_edit_and_validation(self):
        out=self.edit({'research_categories':{'expected':None,'value':'{ CAT_fixture }'},'task_capacity':{'expected':None,'value':'4'},'icon':{'expected':None,'value':'GFX_fixture'},'initial_trait':{'expected':None,'value':'{ organization_modifier = { military_industrial_organization_task_capacity = 1 } }'}})
        info=inspect(out.strip(),self.cat)
        self.assertEqual(info['categories'],['CAT_fixture'])
        self.assertEqual(info['capacity'],'4')
        self.assertIn('# preserve',out)
        self.assertEqual(info['traits'][-1]['bonuses']['organization_modifier']['military_industrial_organization_task_capacity'],'1')
        for k,v in [('task_capacity','1.5'),('research_categories','{ UNKNOWN }'),('allowed','{ always = yes } other = yes'),('initial_trait','{ organization_modifier = { military_industrial_organization_task_capacity = 1.5 } }')]:
            with self.assertRaises(ValueError):self.edit({k:{'expected':None if k!='allowed' else '{ always = yes }','value':v}})
        with self.assertRaises(ValueError):self.edit({'allowed':{'expected':'{ always = yes }','value':None}})
    def test_trait_logic(self):
        out=self.edit({'on_complete':{'expected':None,'value':'{ fixture_effect = yes }'},'special_trait_background':{'expected':None,'value':'yes'}},'trait','A')
        self.assertIn('special_trait_background = yes',out)
        self.assertTrue(inspect(out.strip(),self.cat)['traits'][0]['special_background'])
        self.assertIn('fixture_effect = yes',out)
        self.assertIn('equipment_type = { eq }',out)
    def test_inheritance(self):
        self.cat.org['BASE']={'text':'BASE = { allowed = { always = yes } task_capacity = 3 }','source':'fixture','tokens':set()}
        self.text='ORG = { include = BASE equipment_type = { eq } }'
        d=run({'op':'settings_details','text':self.text,'organization':'ORG','mode':'organization'},self.cat)
        self.assertEqual(next(x for x in d['fields'] if x['key']=='task_capacity')['origin'],'inherited')
        out=self.edit({'task_capacity':{'expected':None,'value':'5'}})
        self.assertEqual(inspect(out,self.cat)['capacity'],'5')
        self.assertIn('include = BASE',out)
    def test_initial_modifier_reuses_writer(self):
        req={'op':'settings_initial_modifier','raw':'{ }','action':'add','block':'organization_modifier','key':'military_industrial_organization_task_capacity','value':'2'}
        out=run(req,self.cat)
        self.assertIn('military_industrial_organization_task_capacity = 2',out['raw'])
        self.assertEqual(out['rows'][0]['value'],'2')
        with self.assertRaises(ValueError):run({**req,'action':'set','raw':out['raw'],'value':'2.5'},self.cat)
        changed=run({**req,'action':'set','raw':out['raw'],'value':'3'},self.cat)
        self.assertEqual(changed['rows'][0]['value'],'3')
        self.assertEqual(run({**req,'action':'remove','raw':changed['raw']},self.cat)['rows'],[])
    def test_copy_logic_and_name_guard(self):
        text=self.text.replace('position = { x = 0 y = 0 }','position = { x = 0 y = 0 } on_complete = { fixture_effect = yes }')
        result=run({'op':'settings_copy_logic','text':text,'organization':'ORG','source':'A','field':'on_complete'},self.cat)
        self.assertIn('fixture_effect = yes',result['value'])
        with self.assertRaises(ValueError):run({'op':'settings_copy_logic','text':text,'organization':'ORG','source':'A','field':'visible'},self.cat)
        with self.assertRaises(ValueError):self.edit({'name':{'expected':None,'value':'OTHER'}})
    def test_visual_references(self):
        self.cat._index_input('history/states/405-Test.txt',b'state={ id=405 }')
        self.cat._index_input('common/country_tags/test.txt',b'PER="countries/Iran.txt"')
        self.cat._index_input('common/technologies/test.txt',b'technologies={ tech_a={categories={CAT_fixture}} }')
        self.cat.loc.update({'STATE_405':'Fixture state','PER':'Iran','tech_a':'Fixture technology'})
        self.cat.org['BASE']={'text':'BASE={allowed={original_tag=PER} available={FROM={owns_state=405 has_tech=tech_a}}}','tokens':set(),'source':'fixture'}
        d=run({'op':'settings_options'},self.cat)['references']
        self.assertIn({'id':'405','label':'Fixture state','defined':True},d['states'])
        self.assertIn({'id':'PER','label':'Iran','defined':True},d['countries'])
        self.assertIn({'id':'tech_a','label':'Fixture technology','defined':True},d['technologies'])
        self.assertIn('owns_state',d['typed'])
        self.assertEqual(self.cat._snapshot()['states'],{'405':'history/states/405-Test.txt'})
    def test_create(self):
        req={'op':'create_org','text':self.text,'token':'NEW','fields':{'allowed':'{ always = yes }','equipment_type':'{ eq }','research_categories':'{ CAT_fixture }','icon':'GFX_fixture'}}
        out=run(req,self.cat)['text']
        self.assertTrue(out.startswith(self.text))
        self.assertEqual(run({'op':'list','text':out},self.cat),['ORG','NEW'])
        self.assertEqual(run({'op':'inspect','text':out,'organization':'NEW'},self.cat)['scope'],['eq'])
        with self.assertRaises(ValueError):run({**req,'token':'ORG'},self.cat)
        with self.assertRaises(ValueError):run({**req,'fields':{'equipment_type':'{ eq }'}},self.cat)
