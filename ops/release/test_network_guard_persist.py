import copy
import importlib.util
from pathlib import Path
import unittest

spec = importlib.util.spec_from_file_location('persist', Path(__file__).with_name('network-guard-persist.py'))
persist = importlib.util.module_from_spec(spec)
spec.loader.exec_module(persist)


class PersistenceTests(unittest.TestCase):
    def test_nft_port_sets_contain_integer_elements(self):
        document = [{'metainfo': {'version': 'test'}},
                    {'rule': {'expr': [{'match': {'right': {'set': [8081, 8082, 8083]}}}]}}]
        self.assertEqual(persist.normalized(document), document[1:])
        changed = copy.deepcopy(document)
        changed[1]['rule']['expr'][0]['match']['right']['set'][0] = 8080
        self.assertNotEqual(persist.normalized(document), persist.normalized(changed))

    def test_volatile_fields_do_not_force_duplicate_rules(self):
        rule = [{'rule': {'handle': 3, 'expr': [{'counter': {'packets': 2, 'bytes': 90}}, {'drop': None}]}}]
        changed = copy.deepcopy(rule)
        changed[0]['rule']['handle'] = 8
        changed[0]['rule']['expr'][0]['counter']['packets'] = 100
        self.assertEqual(persist.normalized(rule), persist.normalized(changed))

    def test_security_change_is_not_ignored(self):
        rule = [{'rule': {'expr': [{'drop': None}]}}]
        self.assertNotEqual(persist.normalized(rule), persist.normalized([{'rule': {'expr': [{'accept': None}]}}]))

    def test_resume_refuses_existing_unit_without_archiving(self):
        from unittest.mock import patch, Mock
        existing = Mock()
        existing.exists.return_value = True
        with patch.object(persist, 'UNIT', existing), patch.object(persist, 'HOME') as home:
            with self.assertRaisesRegex(RuntimeError, 'Existing systemd'):
                persist.archive_partial('20261101T231831Z-39877')
            home.rename.assert_not_called()

    def test_callback_preserves_runtime_table(self):
        callback = persist.rollback_content()
        self.assertNotIn('nft', callback)
        self.assertNotIn('restart', callback)
        self.assertIn('systemctl daemon-reload', callback)

    def test_existing_installation_is_refused_before_writes(self):
        source = Path(persist.__file__).read_text()
        self.assertLess(source.index('if UNIT.exists() or DROP.exists()'), source.index('HOME.mkdir('))
        self.assertLess(source.index("'--on-active=300s'"), source.index('UNIT.write_text('))
        self.assertNotIn("'restart', 'docker", source)


if __name__ == '__main__':
    unittest.main()
