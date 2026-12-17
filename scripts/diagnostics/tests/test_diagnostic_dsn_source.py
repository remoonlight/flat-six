import unittest
from unittest.mock import patch

from scripts.diagnostics.diagnostic_dsn_source import audit_diagnostic_dsn_context
from scripts.diagnostics.x431_definition_binding import GUARDS


class DiagnosticDsnSourceTests(unittest.TestCase):
    def test_unreviewed_library_stops_before_elf_decoding(self):
        with patch('scripts.diagnostics.x431_native_binding._Elf',
                   side_effect=AssertionError('unreviewed source decoded')) as parser:
            for blob in (None, b'', bytes(100), bytearray(100)):
                with self.subTest(kind=type(blob)), self.assertRaisesRegex(ValueError, 'source-unreviewed'):
                    audit_diagnostic_dsn_context(blob, 7, 0, 0xd07,
                                                 {'iComCmtByte': 0, 'token63dByte': 0})
        parser.assert_not_called()

    def test_runtime_byte_context_cannot_default_or_coerce(self):
        for context in (None, {}, {'iComCmtByte': 0}, {'token63dByte': 0},
                        {'iComCmtByte': True, 'token63dByte': 0},
                        {'iComCmtByte': 256, 'token63dByte': 0},
                        {'iComCmtByte': 0, 'token63dByte': -1},
                        {'iComCmtByte': '0', 'token63dByte': 0},
                        {'caller': 'PorscheDiagnoseMain', 'iComCmtByte': 0, 'token63dByte': 0}):
            with self.subTest(context=context), patch(
                    'scripts.diagnostics.diagnostic_dsn_source._caller_source',
                    side_effect=AssertionError('missing context reached source')) as source:
                with self.assertRaisesRegex(ValueError, 'context-bytes-required'):
                    audit_diagnostic_dsn_context(b'model', 7, 0, 0xd07, context)
                source.assert_not_called()

    def test_existing_route_predicate_and_guards_remain_authoritative(self):
        # Caller proof is a fixture here; original ELF/chain is separately
        # verified with the pinned library and native source instructions.
        for flags, com, extra, expected in [(0, 0, 255, True), (0, 1, 0, False),
                (0x0146, 70, 1, True), (0x0146, 70, 0, False), (0xff01, 1, 255, True)]:
            context = {'iComCmtByte': com, 'token63dByte': extra}
            with patch('scripts.diagnostics.diagnostic_dsn_source._caller_source',
                       return_value={'caller': 'PorscheDiagnoseMain', 'fixtureOnly': True}):
                out = audit_diagnostic_dsn_context(b'model', 7, flags, 0xd07, context)
            self.assertEqual(out['sourceRouteEligibleCandidate'], expected)
            self.assertEqual(out['sourceCallerAudit']['caller'], 'PorscheDiagnoseMain')
            self.assertEqual(out['explicitContext']['iComCmtByte'], com)
            self.assertEqual(context, {'iComCmtByte': com, 'token63dByte': extra})
            for key, value in GUARDS.items():
                self.assertEqual(out[key], value)
            self.assertFalse(out['actualContextQualified'])

    def test_foreign_route_and_unreviewed_family_do_not_gain_eligibility(self):
        with patch('scripts.diagnostics.diagnostic_dsn_source._caller_source', return_value={}):
            context = {'iComCmtByte': 0, 'token63dByte': 0}
            out = audit_diagnostic_dsn_context(b'model', 8, 0, 0xd07, context)
            self.assertFalse(out['sourceRouteEligibleCandidate'])
            for key in (0xc07, True, '0xd07'):
                with self.assertRaisesRegex(ValueError, 'family13-fields-invalid'):
                    audit_diagnostic_dsn_context(b'model', 7, 0, key, context)


if __name__ == '__main__':
    unittest.main()
