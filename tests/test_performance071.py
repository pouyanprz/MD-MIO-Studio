import sys, pathlib, tempfile, unittest, os
sys.path.insert(0,str(pathlib.Path(__file__).resolve().parents[1]/'engine'))
from core import Catalogue
from bridge import run
class PerformanceTest(unittest.TestCase):
 def test_scope_and_icon_cache_bounds(self):
  c=Catalogue()
  for i in range(2100):c.icon_preview('fixture_missing_'+str(i))
  self.assertEqual(len(c.icon_cache),2048)
  self.assertNotIn('fixture_missing_0',c.icon_cache)
  recent='fixture_missing_52';c.icon_preview(recent)
  c.icon_preview('fixture_extra')
  self.assertIn(recent,c.icon_cache)
  self.assertNotIn('fixture_missing_53',c.icon_cache)
  self.assertLessEqual(c.icon_cache_bytes,32*1024*1024)
  c.reset();self.assertEqual(len(c.icon_cache),0);self.assertEqual(c.icon_cache_bytes,0)
 def test_incremental_across_process_instances(self):
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d)/'md';loc=root/'localisation/english';loc.mkdir(parents=True);org=root/'common/military_industrial_organization/organizations';org.mkdir(parents=True);cache=pathlib.Path(d)/'cache'/'catalog.json'
   a=org/'a.txt';a.write_text('ORG = { allowed = { always = yes } trait = { token = A name = A position = { x = 0 y = 0 } } }');l=loc/'a.yml';l.write_text('l_english:\n A:0 "First"\n');b=loc/'b.yml';b.write_text('l_english:\n B:0 "Other"\n')
   c=Catalogue();first=c.scan(root,cache_path=cache);self.assertEqual(first['parsed_inputs'],3)
   c=Catalogue();warm=c.scan(root,cache_path=cache);self.assertEqual(warm['cache_hits'],3);self.assertEqual(warm['parsed_inputs'],0);self.assertEqual(first['fingerprint'],warm['fingerprint']);self.assertEqual(c.loc['A'],'First');self.assertIn('A',c.org['ORG']['tokens'])
   l.write_text('l_english:\n A:0 "Changed name"\n');b.unlink();(loc/'c.yml').write_text('l_english:\n C:0 "New"\n');c=Catalogue();updated=c.scan(root,cache_path=cache);self.assertEqual(updated['cache_hits'],1);self.assertEqual(updated['parsed_inputs'],2);self.assertEqual(c.loc,{'A':'Changed name','C':'New'});self.assertNotEqual(first['fingerprint'],updated['fingerprint'])
   cache.write_text('{broken');c=Catalogue();recovered=c.scan(root,cache_path=cache);self.assertEqual(recovered['parsed_inputs'],3);self.assertEqual(c.loc['C'],'New')
 def test_localization_sync_preserves_duplicate_order(self):
  c=Catalogue();c.loc_files={'a.yml':{'K':'old','A':'keep'},'b.yml':{'K':'winner'}};c.loc={'K':'winner','A':'keep'};c.loc_sources={'K':['a.yml','b.yml'],'A':['a.yml']}
  run({'op':'loc_sync','path':'a.yml','text':'l_english:\n K:0 "changed"\n A:0 "keep"\n'},c);self.assertEqual(c.loc['K'],'winner');self.assertEqual(c.loc['A'],'keep');self.assertEqual(c.loc_sources['K'],['a.yml','b.yml'])
  run({'op':'loc_sync','path':'b.yml','text':'l_english:\n Z:0 "new"\n'},c);self.assertEqual(c.loc['K'],'changed');self.assertEqual(c.loc_sources['K'],['a.yml']);self.assertEqual(c.loc['Z'],'new')
 def test_duplicate_archetype_index(self):
  with tempfile.TemporaryDirectory() as d:
   root=pathlib.Path(d);eq=root/'common/units/equipment';eq.mkdir(parents=True)
   (eq/'MD_x_plane_airframes.txt').write_text('duplicate_archetypes = { small_plane_strike_airframe = { archetype = small_plane_airframe type = { tactical_bomber } } }')
   c=Catalogue();c.scan(root);self.assertIn('small_plane_strike_airframe',c.equipment)
   org='ORG = { equipment_type = { small_plane_strike_airframe not_defined_in_fixture } }'
   info=run({'op':'inspect','organization':'ORG','text':org},c)
   self.assertNotIn('Unverified equipment: small_plane_strike_airframe',info['warnings'])
   self.assertIn('Unverified equipment: not_defined_in_fixture',info['warnings'])
 def test_real_archives_warm_cache_equivalence(self):
  with tempfile.TemporaryDirectory() as d:
   cache=pathlib.Path(d)/'cache.json';a=Catalogue();first=a.scan(os.environ['MD_TEST_SOURCE'],cache_path=cache);b=Catalogue();second=b.scan(os.environ['MD_TEST_SOURCE'],cache_path=cache)
   for field in ('org','equipment','groups','categories','icons','icon_paths','mods','samples','loc','loc_files','loc_sources','mio_icons','errors'):self.assertEqual(getattr(a,field),getattr(b,field))
   self.assertEqual(second['parsed_inputs'],0);self.assertGreater(second['cache_hits'],0);self.assertEqual(first['fingerprint'],second['fingerprint'])
