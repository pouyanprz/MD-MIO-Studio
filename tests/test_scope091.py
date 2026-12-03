import unittest
from core import Catalogue, inspect
from bridge import run

class ScopeTest(unittest.TestCase):
    def setUp(self):
        self.cat=Catalogue()
        self.cat._index_input('common/units/equipment/test.txt',b'equipments={ airframe={is_archetype=yes type={air fighter} interface_category=interface_category_air} model_1={archetype=airframe} rotor={is_archetype=yes type=helicopter} ship={is_archetype=yes type=naval} } duplicate_archetypes={ cas_frame={archetype=airframe type=cas} }')
        self.cat._index_input('common/equipment_groups/test.txt',b'aviation={equipment_type={airframe cas_frame rotor}} mixed={equipment_type={aviation ship}} broken={equipment_type={missing}}')
        from scope091 import finalize
        finalize(self.cat)
        self.cat.icon_paths['GFX_military_industrial_organization_airframe']='gfx/interface/mio/fixture.dds'
        self.cat.icons['GFX_military_industrial_organization_airframe']='fixture.gfx'
        self.source='ORG={\n\tallowed={always=yes}\n\tequipment_type={aviation} # keep\n\ttrait={token=A position={x=0 y=0} limit_to_equipment_type={airframe} # keep A\n\t}\n\ttrait={token=B position={x=1 y=0}}\n}'
    def call(self,mode,ids,targets=(),expected=None,text=None):
        text=text or self.source;info=inspect(text,self.cat)
        return run({'op':'scope_edit','text':text,'organization':'ORG','mode':mode,'ids':ids,'targets':list(targets),'expectedScope':info['scope'],'expectedTraits':expected or {t['id']:t['scope'] for t in info['traits'] if t['id'] in targets}},self.cat)['text']
    def test_catalogue_and_compatibility(self):
        data=run({'op':'scope_catalogue'},self.cat);by={r['id']:r for r in data['rows']}
        self.assertIn('category',by['fighter']['kinds'])
        self.assertEqual(self.cat.expand(['fighter']),self.cat.expand(['airframe']))
        self.assertIn('archetype',by['cas_frame']['kinds'])
        self.assertTrue(self.cat.expand(['model_1'])<=self.cat.expand(['airframe']))
        self.assertFalse(self.cat.expand(['cas_frame'])<=self.cat.expand(['airframe']))
        self.assertFalse(by['broken']['verified'])
        self.assertEqual(by['aviation']['members'],['airframe','cas_frame','rotor'])
        self.assertEqual(by['airframe']['sprite'],'GFX_military_industrial_organization_airframe')
        self.assertEqual(by['model_1']['iconOrigin'],'archetype')
    def test_group_sprite_fallback(self):
        self.cat.icon_paths['GFX_aviation']='gfx/interface/mio/aviation.dds'
        self.cat.icons['GFX_aviation']='fixture.gfx'
        by={r['id']:r for r in run({'op':'scope_catalogue'},self.cat)['rows']}
        self.assertEqual(by['cas_frame']['sprite'],'GFX_aviation')
        self.assertEqual(by['cas_frame']['iconOrigin'],'group')
        self.assertEqual(by['cas_frame']['iconGroup'],'aviation')
        self.assertEqual(by['airframe']['iconOrigin'],'exact')
        self.assertEqual(by['aviation']['iconOrigin'],'exact')
    def test_group_lookup_matches_direct_membership_order(self):
        # Compare optimized lookup with the previous exhaustive lookup,
        # including ordinary model archetypes and overlapping groups.
        from scope091 import catalogue, index
        self.cat.groups.update({'z_small':['airframe'], 'a_small':['airframe'],
                                'model_only':['model_1'], 'large':['airframe','rotor','ship']})
        for group in self.cat.groups:
            self.cat.icon_paths['GFX_'+group]='gfx/'+group+'.dds'
        self.cat.texture_file=lambda key: None
        rows={r['id']:r for r in catalogue(self.cat)['rows']}
        for k in ('model_1','rotor','ship','cas_frame'):
            m=index(self.cat)['meta'].get(k,{})
            member=m.get('archetype') if m.get('kind')=='equipment' and m.get('archetype') else k
            groups=sorted((g for g,items in self.cat.groups.items() if k in items or member in items),
                          key=lambda g:(len(self.cat.groups[g]),g))
            self.assertTrue(groups)
            self.assertEqual(rows[k]['iconGroup'],groups[0])
            self.assertEqual(rows[k]['sprite'],'GFX_'+groups[0])
        self.assertEqual(rows['airframe']['iconOrigin'],'exact')
        self.assertEqual(rows['model_1']['iconGroup'],'a_small')
    def test_scanned_catalogue_snapshot_invalidation(self):
        import pathlib, tempfile
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            eq=root/'common/units/equipment';eq.mkdir(parents=True)
            (eq/'fixture.txt').write_text('equipments={ fixture_frame={is_archetype=yes} }')
            loc=root/'localisation/english';loc.mkdir(parents=True)
            f=loc/'fixture.yml';f.write_text('l_english:\n fixture_frame:0 "Original"\n')
            cat=Catalogue();cat.scan(root)
            first=run({'op':'scope_catalogue'},cat)
            self.assertIs(first,run({'op':'scope_catalogue'},cat))
            run({'op':'loc_sync','path':'localisation/english/fixture.yml','text':'l_english:\n fixture_frame:0 "Changed"\n'},cat)
            second=run({'op':'scope_catalogue'},cat)
            self.assertIsNot(first,second)
            self.assertEqual(next(r for r in second['rows'] if r['id']=='fixture_frame')['label'],'Changed')
            self.assertIs(second,run({'op':'scope_catalogue'},cat))
            cat.scan(root)
            third=run({'op':'scope_catalogue'},cat)
            self.assertIsNot(second,third)
            self.assertEqual(first,third)
    def test_edits_atomic(self):
        changed=self.call('organization',['mixed'])
        self.assertEqual(inspect(changed,self.cat)['scope'],['mixed'])
        self.assertIn('# keep',changed)
        with self.assertRaisesRegex(ValueError,'invalidate'):self.call('organization',['rotor'])
        with self.assertRaisesRegex(ValueError,'unverified'):self.call('organization',['aviation','broken'])
        with self.assertRaisesRegex(ValueError,'outside'):self.call('traits',['ship'],['A','B'])
        changed=self.call('traits',['model_1'],['A','B'])
        self.assertEqual([t['scope'] for t in inspect(changed,self.cat)['traits']],[['model_1'],['model_1']])
        self.assertIn('# keep A',changed)
        changed=self.call('traits',[],['A','B'],text=changed)
        self.assertEqual([t['scope'] for t in inspect(changed,self.cat)['traits']],[[],[]])
        self.assertIn('# keep A',changed)
        with self.assertRaisesRegex(ValueError,'changed'):self.call('traits',['rotor'],['A'],{'A':[]})
    def test_missing_local_scope(self):
        self.cat.org['BASE']={'text':'BASE={allowed={always=yes} equipment_type={aviation}}','tokens':set(),'source':'fixture'}
        src='ORG={include=BASE trait={token=A position={x=0 y=0}}}'
        changed=self.call('organization',['mixed'],text=src)
        self.assertEqual(inspect(changed,self.cat)['scope'],['mixed'])
        self.assertIn('include=BASE',changed)
