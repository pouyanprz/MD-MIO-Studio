import json, pathlib, subprocess, sys, tempfile, unittest

class ReleaseAuditTest(unittest.TestCase):
    def test_read_only_audit(self):
        with tempfile.TemporaryDirectory() as d:
            root=pathlib.Path(d)
            eq=root/'common/units/equipment';eq.mkdir(parents=True)
            groups=root/'common/equipment_groups';groups.mkdir(parents=True)
            org=root/'common/military_industrial_organization/organizations';org.mkdir(parents=True)
            (eq/'fixture.txt').write_text('equipments = { fixture_eq = { is_archetype = yes } }',encoding='utf-8')
            (groups/'fixture.txt').write_text('fixture_group = { equipment_type = { fixture_eq } }',encoding='utf-8')
            (org/'fixture.txt').write_text(' '.join(prefix+'_fixture = { equipment_type = { fixture_group } trait = { token = '+prefix+'_trait position = { x = 0 y = 0 } } }' for prefix in ('PER','USA','SOV')),encoding='utf-8')
            before={p.relative_to(root):p.read_bytes() for p in root.rglob('*') if p.is_file()}
            script=pathlib.Path(__file__).resolve().parents[1]/'scripts/audit099.py'
            result=subprocess.run([sys.executable,str(script),str(root)],check=True,capture_output=True,text=True,encoding='utf-8')
            report=json.loads(result.stdout)
            self.assertEqual(report['warm_scan']['parsed_inputs'],0)
            self.assertEqual(report['audit_organizations'],3)
            for prefix in ('PER_','USA_','SOV_'):
                self.assertEqual(report['representatives'][prefix]['traits'],1)
            self.assertEqual(before,{p.relative_to(root):p.read_bytes() for p in root.rglob('*') if p.is_file()})
