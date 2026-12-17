import struct
import unittest
from copy import deepcopy
from unittest.mock import patch

from scripts.diagnostics.coding_menu_source import CodingMenuSource, _menu_tables, _profile_field_matches


def fixture(families):
    blob = bytearray(0x1d + 1 + 9 * len(families))
    struct.pack_into('<I', blob, 0x19, 0x1d)
    blob[0x1d] = len(families)
    for i, (family, metadata, rows) in enumerate(families):
        struct.pack_into('<BII', blob, 0x1e + i * 9, family, metadata, len(blob))
        blob += bytes([len(rows)])
        for row in rows:
            blob += struct.pack('<HIHBB', *row)
    return bytes(blob)


class CodingMenuSourceTests(unittest.TestCase):
    def model(self):
        # Structural/API fixture only; the constructor never admits this blob.
        source = CodingMenuSource.__new__(CodingMenuSource)
        source._families = _menu_tables(fixture([
            (13, 0xff00000d, [(3076, 0x81810155, 0x600, 2, 3),
                             (3076, 0x81810155, 0x601, 255, 7),
                             (3077, 0x81810155, 0x602, 0, 1)]),
            (14, 0xff00000e, [(3076, 0x81810155, 0x700, 1, 0)])]))
        return source

    def test_constructor_requires_unchanged_original_bytes(self):
        for blob in (b'', bytes(186584), bytearray(186584), None, fixture([(13, 0, [])])):
            with self.subTest(kind=type(blob)), self.assertRaisesRegex(ValueError, 'source-unreviewed'):
                CodingMenuSource(blob)

    def test_resolution_requires_exact_family_system_and_action(self):
        source = self.model()
        out = source.resolve(13, 3076, 0x81810155)
        self.assertEqual([(r['pid'], r['byteSelector'], r['bitSelector']) for r in out['fields']],
                         [(0x600, 2, 3), (0x601, 255, 7)])
        self.assertEqual(source.resolve(14, 3076, 0x81810155)['fields'][0]['pid'], 0x700)
        self.assertEqual(source.resolve(13, 3077, 0x81810155)['fields'][0]['pid'], 0x602)
        for args, error in [((12, 3076, 0x81810155), 'family-missing'),
                            ((13, 3078, 0x81810155), 'action-missing'),
                            ((13, 3076, 0x81810156), 'action-missing')]:
            with self.assertRaisesRegex(ValueError, error):
                source.resolve(*args)

    def test_returned_values_do_not_mutate_the_source_or_grant_execution(self):
        source = self.model()
        out = source.resolve(13, 3076, 0x81810155)
        for key in ('vehicleApplicabilityQualified', 'codingWriteQualified',
                    'codingRestoreQualified', 'executionEnabled'):
            self.assertIs(out[key], False)
        out['fields'][0]['pid'] = 0
        source.index()[0]['metadataWord'] = 0
        self.assertEqual(source.resolve(13, 3076, 0x81810155)['fields'][0]['pid'], 0x600)
        self.assertEqual(source.index()[0]['metadataWord'], 0xff00000d)

    def test_selector_types_and_ranges_do_not_coerce_or_fall_back(self):
        source = self.model()
        for index, value in [(0, True), (0, -1), (0, 256), (1, '3076'),
                             (1, 65536), (2, 2**32), (2, False)]:
            args = [13, 3076, 0x81810155]
            args[index] = value
            with self.assertRaisesRegex(ValueError, 'selector-invalid'):
                source.resolve(*args)

    def test_structural_reader_rejects_truncation_and_token_array_overflow(self):
        good = fixture([(13, 0, [(1, 2, 3, 4, 5)])])
        for blob in (good[:20], good[:-1]):
            with self.assertRaises(ValueError):
                _menu_tables(blob)
        bad = bytearray(good)
        bad[0x1d] = 101
        with self.assertRaisesRegex(ValueError, 'index-truncated-or-overflow'):
            _menu_tables(bad)
        bad = bytearray(good)
        bad[struct.unpack_from('<I', bad, 0x23)[0]] = 101
        with self.assertRaisesRegex(ValueError, 'rows-truncated-or-overflow'):
            _menu_tables(bad)

    def test_duplicate_families_reject_and_duplicate_fields_preserve_order(self):
        with self.assertRaisesRegex(ValueError, 'family-ambiguous'):
            _menu_tables(fixture([(13, 0, []), (13, 1, [])]))
        row = (1, 2, 3, 4, 5)
        fields = _menu_tables(fixture([(13, 0, [row, row])]))[0][3]
        self.assertEqual(tuple(r[1:] for r in fields), (row, row))
        self.assertEqual(fields[1][0] - fields[0][0], 10)

    def test_profile_matching_uses_original_record_pid_and_preserves_names(self):
        field = dict(sourceOffset=42, sourceRecordIndex=0, originalPrefixHex='222e0000060000',
                     byteOffset=2, bitOffset=3)
        negative = {**field, 'sourceOffset': 43, 'byteOffset': -1}
        unsupported = {**field, 'sourceOffset': 44, 'originalPrefixHex': 'bad'}
        name = dict(at=42, displayName='Source field', source={'variant': 'V'})
        profile = dict(coding=dict(requestGroups=[dict(requestHex='22ABCD',
                       fields=[field, negative, unsupported], namedFields=[name])]))
        selector = dict(sourceOffset=1, pid=0x600, byteSelector=2, bitSelector=3)
        out = _profile_field_matches(profile, [selector])
        self.assertTrue(out['everySelectorUnique'])
        found = out['selectorMatches'][0]['matches'][0]
        self.assertEqual(found['sourceOffset'], 42)
        self.assertEqual(found['readRequestHex'], '22ABCD')
        self.assertEqual(found['nameCandidates'][0]['displayName'], 'Source field')
        self.assertEqual(out['unsupportedFieldRecords'], [44])
        found['nameCandidates'][0]['source']['variant'] = 'changed'
        self.assertEqual(name['source']['variant'], 'V')
        self.assertFalse(_profile_field_matches(profile, [{**selector, 'byteSelector': 255}])['allSelectorsMatched'])

    def test_profile_matching_retains_ambiguity_and_missing_fields(self):
        field = dict(sourceOffset=42, sourceRecordIndex=0, originalPrefixHex='222e0000060000',
                     byteOffset=2, bitOffset=3)
        profile = dict(coding=dict(requestGroups=[dict(requestHex='220600',
                       fields=[field, {**field, 'sourceOffset': 43, 'sourceRecordIndex': 1}], namedFields=[])]))
        before = deepcopy(profile)
        selector = dict(sourceOffset=1, pid=0x600, byteSelector=2, bitSelector=3)
        out = _profile_field_matches(profile, [selector])
        self.assertTrue(out['allSelectorsMatched'])
        self.assertFalse(out['everySelectorUnique'])
        self.assertEqual([m['sourceOffset'] for m in out['selectorMatches'][0]['matches']], [42, 43])
        out = _profile_field_matches(profile, [selector, {**selector, 'pid': 0x601}])
        self.assertFalse(out['allSelectorsMatched'])
        self.assertFalse(out['everySelectorUnique'])
        self.assertEqual(profile, before)

    def test_unreviewed_target_menu_stops_before_catalog_lookup(self):
        source = self.model()
        with patch('scripts.diagnostics.pdk_read._source_profile', side_effect=AssertionError('catalog reached')) as lookup:
            for blob in (None, b'', bytes(35223), bytearray(35223)):
                with self.assertRaisesRegex(ValueError, 'target-source-unreviewed'):
                    source.profile_reference(blob, generation='981', ecu_id=7,
                                             profile_id='model', action_id=1)
        lookup.assert_not_called()


if __name__ == '__main__':
    unittest.main()
