import struct
import unittest

from scripts.diagnostics.piwis_database import RECORD_LIMIT
from scripts.diagnostics.piwis_service_states import (
    COLLECTION_LIMIT, SOURCE_KERNEL_SHA256, diag_com_metadata, ecu_state_metadata,
    table_row_stream_metadata,
    table_parameter_metadata,
)

TABLES = {'AStringData': {i: {'text': name} for i, name in enumerate(
    ['service', 'request', 'pool', 'response', 'state', 'SESSION', 'other'], 1)},
    'UStringData': {}}


def named(key=5, attributes=(6,)):
    return struct.pack('<III', key, 2, 3) + bytes([len(attributes)]) + b''.join(
        struct.pack('<I', value) for value in attributes)


def body(states=None, transitions=None):
    states = [named()] if states is None else states
    transitions = [] if transitions is None else transitions
    return (struct.pack('<6I', 0, 1, 1, 0, 0, 1) + b'\x01' + struct.pack('<II', 2, 3)
            + struct.pack('<HIII', 1, 4, 2, 3) + struct.pack('<HHI', 0, 0, 1)
            + struct.pack('<HBBB', 0x6a04, 1, 0, 3)
            + struct.pack('<H', len(transitions)) + b''.join(transitions)
            + struct.pack('<H', len(states)) + b''.join(states) + b'\x00')


def parse(raw, start=0, **kwargs):
    return diag_com_metadata(raw, start, TABLES,
        kernel_sha256=kwargs.get('kernel_sha256', SOURCE_KERNEL_SHA256))


class ServiceStateTests(unittest.TestCase):
    def test_body_has_distinct_ordinary_and_attributed_references(self):
        raw = body(transitions=[named(7, (6, 7))])
        result = parse(raw)
        fields = result['fields']
        self.assertEqual(result['end'], len(raw))
        self.assertNotIn('attributes', fields['positiveResponses']['items'][0]['reference'])
        self.assertEqual([r['text'] for r in fields['states']['items'][0]['reference']['attributes']], ['SESSION'])
        self.assertEqual([r['text'] for r in fields['transitions']['items'][0]['reference']['attributes']], ['SESSION', 'other'])
        self.assertFalse(result['stateBindingsVerified'])
        self.assertFalse(result['executionEnabled'])

    def test_zero_or_multiple_attributes_and_duplicate_names_are_preserved(self):
        fields = parse(body(states=[named(attributes=()), named(attributes=(6, 7))]))['fields']
        self.assertEqual(fields['states']['declaredCount'], 2)
        self.assertEqual([len(r['reference']['attributes']) for r in fields['states']['items']], [0, 2])
        self.assertEqual([r['name']['text'] for r in fields['states']['items']], ['state', 'state'])

    def test_offset_and_tail_are_owned_by_enclosing_reader(self):
        raw = b'prefix' + body() + b'#>\0'
        result = parse(raw, 6)
        self.assertEqual(result['start'], 6)
        self.assertEqual(raw[result['end']:], b'#>\0')

    def test_unknown_ids_stay_in_the_selected_pool(self):
        result = parse(body(states=[named(123, (456,))]))['fields']['states']['items'][0]
        self.assertFalse(result['name']['resolved'])
        self.assertFalse(result['reference']['attributes'][0]['resolved'])
        self.assertFalse(result['reference']['bindingVerified'])

    def test_truncation_at_every_byte_is_rejected(self):
        raw = body(transitions=[named(7, (6, 7))])
        for n in range(len(raw)):
            with self.subTest(bytes=n), self.assertRaises(ValueError):
                parse(raw[:n])

    def test_null_name_and_oversized_collection_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'null-service-reference-name'):
            parse(body(states=[named(0)]))
        raw = bytearray(body(states=[]))
        raw[-3:-1] = struct.pack('<H', COLLECTION_LIMIT + 1)
        with self.assertRaisesRegex(ValueError, 'service-reference-count-limit'):
            parse(raw)

    def test_unqualified_kernel_input_and_flags_are_rejected(self):
        with self.assertRaisesRegex(ValueError, 'kernel-unqualified'):
            parse(body(), kernel_sha256='0' * 64)
        for raw, start in [(body(), -1), (body(), True), (body(), len(body())),
                           (b'x' * (RECORD_LIMIT + 1), 0), ('text', 0)]:
            with self.subTest(start=start), self.assertRaisesRegex(ValueError, 'input-bounds'):
                parse(raw, start)
        raw = bytearray(body()); raw[-1] = 2
        with self.assertRaisesRegex(ValueError, 'presence'):
            parse(raw)

    def test_unqualified_suppression_branch_is_not_silently_skipped(self):
        raw = body()[:-1] + b'\x01' + b'not-qualified'
        with self.assertRaisesRegex(ValueError, 'response-suppression-unqualified'):
            parse(raw)


def state_record(kind=0x1a0):
    raw = struct.pack('<H6I', kind, 0, 0, 5, 0, 0, 1)
    if kind == 0x1a0:
        raw += struct.pack('<H', 1) + named(7, ())
    elif kind == 0x1a3:
        raw += struct.pack('<IH', 6, 1) + named(5, ())
        raw += struct.pack('<IH', 5, 1) + named(7, ())
    elif kind == 0x1ac:
        raw += struct.pack('<IIBIIB', 2, 3, 0, 4, 3, 0) + b'\x00'
    return raw + b'#>\0'


def state_parse(raw, **kwargs):
    return ecu_state_metadata(raw, TABLES,
        kernel_sha256=kwargs.get('kernel_sha256', SOURCE_KERNEL_SHA256))


class EcuStateTests(unittest.TestCase):
    def test_state_preserves_attributed_transition_references(self):
        result = state_parse(state_record())
        self.assertEqual(result['fields']['shortName']['text'], 'state')
        ref = result['fields']['transitions']['items'][0]['reference']
        self.assertEqual(ref['attributes'], [])
        self.assertFalse(ref['bindingVerified'])

    def test_chart_initial_state_is_a_declaration(self):
        result = state_parse(state_record(0x1a3))
        self.assertEqual(result['fields']['semantic']['text'], 'SESSION')
        self.assertEqual(result['fields']['initialStateName']['text'], 'state')
        self.assertFalse(result['stateBindingsVerified'])
        self.assertFalse(result['executionEnabled'])

    def test_transition_preserves_distinct_source_and_target(self):
        fields = state_parse(state_record(0x1ac))['fields']
        self.assertEqual(fields['sourceState']['nativeField08']['id'], 2)
        self.assertEqual(fields['targetState']['nativeField08']['id'], 4)
        self.assertFalse(fields['conditionPresent'])

    def test_every_truncated_record_fails(self):
        for kind in (0x1a0, 0x1a3, 0x1ac):
            raw = state_record(kind)
            for n in range(len(raw)):
                with self.subTest(kind=kind, size=n), self.assertRaises(ValueError):
                    state_parse(raw[:n])

    def test_wrong_footer_depth_or_trailing_bytes_fail(self):
        raw = state_record()
        for tail in (b'#>\x01', b'#x\0', b'#>\0extra'):
            with self.subTest(tail=tail), self.assertRaisesRegex(ValueError, 'record-framing'):
                state_parse(raw[:-3] + tail)

    def test_unsupported_transition_condition_is_not_skipped(self):
        raw = state_record(0x1ac)
        with self.assertRaisesRegex(ValueError, 'transition-condition-unqualified'):
            state_parse(raw[:-4] + b'\x01unqualified#>\0')
        with self.assertRaisesRegex(ValueError, 'presence'):
            state_parse(raw[:-4] + b'\x02#>\0')

    def test_unqualified_kernel_kind_and_input_fail(self):
        for raw in (b'', b'x', 'text', b'x' * (RECORD_LIMIT + 1)):
            with self.assertRaisesRegex(ValueError, 'input-bounds'):
                state_parse(raw)
        with self.assertRaisesRegex(ValueError, 'record-type-unqualified'):
            state_parse(state_record(0x99))
        with self.assertRaisesRegex(ValueError, 'kernel-unqualified'):
            state_parse(state_record(), kernel_sha256='0' * 64)


ROW_STREAMS = bytes.fromhex('233e004101233e01233c00420000233e01233c00')


def row_parse(streams=ROW_STREAMS, **kwargs):
    raw = struct.pack('<H', 0xac) + b'fixed' + streams
    return table_row_stream_metadata(raw, 7, TABLES,
        kernel_sha256=kwargs.get('kernel_sha256', SOURCE_KERNEL_SHA256))


class TableRowStreamTests(unittest.TestCase):
    def test_source_flag_empty_references_and_nested_footers(self):
        result = row_parse()
        self.assertEqual(result['fields']['nativeField170Raw'], 1)
        self.assertEqual(result['fields']['declaredPreconditions'], 0)
        self.assertEqual([s['nameRaw'] for s in result['fields']['streams']], [65, 66])
        self.assertFalse(result['fields']['preconditionSemanticsVerified'])
        self.assertFalse(result['enclosingRowLayoutVerified'])
        self.assertFalse(result['executionEnabled'])

    def test_raw_flag_is_preserved_without_promoting_it_to_permission(self):
        for flag in (0, 1, 2, 255):
            raw = bytearray(ROW_STREAMS); raw[4] = flag
            result = row_parse(raw)
            self.assertEqual(result['fields']['nativeField170Raw'], flag)
            self.assertFalse(result['fields']['nativeFlagSemanticsVerified'])

    def test_truncated_stream_envelopes_are_rejected(self):
        for n in range(len(ROW_STREAMS)):
            with self.subTest(bytes=n), self.assertRaises(ValueError):
                row_parse(ROW_STREAMS[:n])

    def test_nonempty_preconditions_wrong_depth_and_unknown_names_reject(self):
        for i, value in ((12, 1), (7, 2), (11, 67)):
            raw = bytearray(ROW_STREAMS); raw[i] = value
            with self.subTest(offset=i), self.assertRaises(ValueError):
                row_parse(raw)

    def test_wrong_kind_kernel_and_offset_reject(self):
        with self.assertRaisesRegex(ValueError, 'kernel-unqualified'):
            row_parse(kernel_sha256='0' * 64)
        for raw, start in [(b'x', 0), (b'xx' + ROW_STREAMS, 2),
                           (b'\xac\x00' + ROW_STREAMS, True),
                           (b'\xac\x00' + ROW_STREAMS, -1)]:
            with self.assertRaises(ValueError):
                table_row_stream_metadata(raw, start, TABLES, kernel_sha256=SOURCE_KERNEL_SHA256)


def reference_table_row():
    return (struct.pack('<HI', 0xac, 11) + b'\0\0\0'
            + struct.pack('<6I', 0, 0, 5, 0, 0, 1)
            + struct.pack('<BI', 0, 0) + b'\x08'
            + struct.pack('<II', 0, 0) + bytes([1, 27])
            + struct.pack('<II', 2, 3) + ROW_STREAMS)


def table_parse(raw, **kwargs):
    return table_parameter_metadata(raw, TABLES,
        kernel_sha256=kwargs.get('kernel_sha256', SOURCE_KERNEL_SHA256))


class TableParameterTests(unittest.TestCase):
    def test_fixed_fields_and_named_fields_share_the_same_enclosing_record(self):
        raw = reference_table_row(); result = table_parse(raw)
        self.assertEqual(result['key']['id'], 11)
        self.assertEqual(result['fixedFieldsEnd'], 57)
        self.assertEqual(result['fixedFields']['objectReference']['nativeField08']['id'], 2)
        self.assertEqual(result['namedFields']['nativeField170Raw'], 1)
        self.assertEqual(result['end'], len(raw))
        self.assertFalse(result['referenceBindingsVerified'])
        self.assertFalse(result['runtimeConstructionQualified'])
        self.assertFalse(result['executionEnabled'])

    def test_each_unqualified_audience_flag_rejects(self):
        for offset in (6, 7, 8):
            raw = bytearray(reference_table_row()); raw[offset] = 1
            with self.subTest(offset=offset), self.assertRaisesRegex(ValueError, 'audience-unqualified'):
                table_parse(raw)

    def test_other_parameter_kinds_and_reference_types_reject(self):
        for offset, value in ((47, 2), (48, 28)):
            raw = bytearray(reference_table_row()); raw[offset] = value
            with self.subTest(offset=offset), self.assertRaisesRegex(ValueError, 'reference-layout-unqualified'):
                table_parse(raw)

    def test_all_truncated_rows_reject(self):
        raw = reference_table_row()
        for n in range(len(raw)):
            with self.subTest(bytes=n), self.assertRaises(ValueError):
                table_parse(raw[:n])

    def test_wrong_record_kernel_and_input_reject(self):
        with self.assertRaisesRegex(ValueError, 'kernel-unqualified'):
            table_parse(reference_table_row(), kernel_sha256='0' * 64)
        with self.assertRaisesRegex(ValueError, 'record-type-unqualified'):
            table_parse(b'xx' + reference_table_row()[2:])
        for raw in (b'', b'x', 'text', b'x' * (RECORD_LIMIT + 1)):
            with self.assertRaisesRegex(ValueError, 'input-bounds'):
                table_parse(raw)


if __name__ == '__main__':
    unittest.main()
