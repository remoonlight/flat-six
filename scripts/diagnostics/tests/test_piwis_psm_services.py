import hashlib
import gzip
import struct
import zlib
from dataclasses import FrozenInstanceError
import unittest
from unittest.mock import patch
import xml.etree.ElementTree as ET

from scripts.diagnostics import piwis_psm_services as source
from scripts.diagnostics.tests.test_piwis_key_index import page, MAGIC


BASE = "[Protocol]CAN_D_Gx.[FunctionalGroup]FunctionalGroupUDS.[EcuBaseVariant]PSM."
KEY = BASE + "[EcuVariant]PSM_a012"
SERVICES = {"RollenmodusStartRoutine": "fixture_start", "RollenmodusRequestRoutineResults": "fixture_result",
            "RollenmodusStopRoutine": "fixture_stop"}


def fixture():
    n = source._NS
    root = ET.Element(n + "diff-content")
    seq = ET.SubElement(ET.SubElement(root, n + "test-sequences"), n + "test-sequence")
    ET.SubElement(ET.SubElement(seq, n + "definition"), n + "identifier").text = source._CTS
    refs = ET.SubElement(seq, n + "references")
    for key, name in SERVICES.items():
        ref = ET.SubElement(refs, n + "element-reference", {"type": "SERVICE"})
        for tag, value in (("access-key", source._ACCESS_PATTERN), ("short-name", name), ("result", "UNCHANGED")):
            ET.SubElement(ref, n + tag).text = value
        info = ET.SubElement(ET.SubElement(ref, n + "tool-infos"), n + "tool-info")
        ET.SubElement(info, n + "key").text = "service-variable"
        ET.SubElement(info, n + "value").text = key
    return root


class PiwisPsmServiceTests(unittest.TestCase):
    def reader(self, root=None):
        data = ET.tostring(root if root is not None else fixture())
        workflow, reader = b"synthetic flow", b"synthetic map reader"
        with patch.multiple(source, SERVICE_MAP_SHA256=hashlib.sha256(data).hexdigest(),
                            FLOW_SHA256=hashlib.sha256(workflow).hexdigest(),
                            MAP_READER_CLASS_SHA256=hashlib.sha256(reader).hexdigest()):
            return source.PsmRollerSourceServices(data, workflow=workflow, reader_class=reader)

    def test_exact_names_return_together_and_caller_cannot_change_future_results(self):
        reader = self.reader()
        result = reader.resolve_access_key(KEY)
        self.assertEqual(result, SERVICES)
        result.clear()
        self.assertEqual(reader.resolve_access_key(KEY), SERVICES)
        for variant in ("PSM_a", "PSM_a001", "PSM_a012", "PSM_afuture", "PSM_a.*", "PSM_a中文"):
            self.assertEqual(reader.resolve_access_key(BASE + "[EcuVariant]" + variant), SERVICES)

    def test_protocol_group_base_and_variant_are_case_sensitive_without_fallback(self):
        reader = self.reader()
        for key in (KEY.replace("CAN_D_Gx", "CAN_D_Gw"), KEY.replace("FunctionalGroupUDS", "FunctionalGroupKWP"),
                    KEY.replace("PSM.", "PSM2."), KEY.replace("PSM_a", "PSM_b"), KEY.replace("PSM_a", "psm_a"),
                    BASE.rstrip("."), "PSM_a012", KEY + "\n", " " + KEY, KEY.replace("[EcuVariant]", "EcuVariant")):
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "unmatched"):
                reader.resolve_access_key(key)

    def test_java_dot_line_terminators_and_source_marker_order_are_preserved(self):
        reader = self.reader()
        for terminator in ("\n", "\r", "\x85", "\u2028", "\u2029"):
            for key in (KEY + terminator, BASE + terminator + "[EcuVariant]PSM_a001"):
                with self.subTest(key=key), self.assertRaisesRegex(ValueError, "unmatched"):
                    reader.resolve_access_key(key)
        # The native reader compares the base before the first marker, then
        # uses the suffix after the last marker. This observation is not a
        # vehicle-identity check; malformed/foreign identities remain gated.
        self.assertEqual(reader.resolve_access_key(BASE + "[EcuVariant]ignored[EcuVariant]PSM_a001"), SERVICES)

    def test_unknown_or_nonstring_keys_are_rejected(self):
        reader = self.reader()
        for value in (None, [], {}, True, 1, b"key", "", "x" * 4097):
            with self.subTest(value=type(value)), self.assertRaisesRegex(ValueError, "invalid"):
                reader.resolve_access_key(value)

    def test_missing_duplicate_changed_or_unsupported_references_reject_complete_map(self):
        n = source._NS
        for case in ("missing", "duplicate", "changed", "foreign-pattern", "not-service", "empty-name", "missing-info"):
            root = fixture(); refs = root.find(n + "test-sequences/" + n + "test-sequence/" + n + "references")
            if case == "missing": refs.remove(refs[0])
            elif case == "duplicate": refs[1].find(n + "tool-infos/" + n + "tool-info/" + n + "value").text = "RollenmodusStartRoutine"
            elif case == "changed": refs[0].find(n + "result").text = "CHANGED"
            elif case == "foreign-pattern": refs[0].find(n + "access-key").text = BASE + "[EcuVariant]PSM_b.*"
            elif case == "not-service": refs[0].set("type", "PARAMETER")
            elif case == "empty-name": refs[0].find(n + "short-name").text = None
            else: refs[0].remove(refs[0].find(n + "tool-infos"))
            with self.subTest(case=case), self.assertRaises(ValueError):
                self.reader(root)

    def test_primary_tool_info_and_exact_cts_are_required(self):
        n = source._NS
        root = fixture(); seq = root.find(n + "test-sequences/" + n + "test-sequence")
        info = seq.find(n + "references/" + n + "element-reference/" + n + "tool-infos")
        extra = ET.Element(n + "tool-info"); ET.SubElement(extra, n + "value").text = "wrong-first-key"; info.insert(0, extra)
        with self.assertRaisesRegex(ValueError, "reference"):
            self.reader(root)
        for case in ("missing-sequence", "duplicate-sequence", "wrong-root"):
            root = fixture(); seqs = root.find(n + "test-sequences")
            if case == "missing-sequence": seqs[0].find(n + "definition/" + n + "identifier").text = "CTc_OTHER"
            elif case == "duplicate-sequence": seqs.append(ET.fromstring(ET.tostring(seqs[0])))
            else: root.tag = "diff-content"
            with self.subTest(case=case), self.assertRaises(ValueError):
                self.reader(root)

    def test_all_three_source_fingerprints_are_required(self):
        for table, flow, cls in ((b"", b"", b""), (None, b"", b""), (b"", None, b""), (b"", b"", None)):
            with self.subTest(table=table), self.assertRaisesRegex(ValueError, "fingerprint"):
                source.PsmRollerSourceServices(table, workflow=flow, reader_class=cls)

    def source_database(self, *, missing=None, wrong_name=False, bad_offset=False):
        # Synthetic PBL/zlib records, not copied original service definitions.
        pool = {100: SERVICES["RollenmodusStartRoutine"], 101: SERVICES["RollenmodusStopRoutine"],
                102: SERVICES["RollenmodusRequestRoutineResults"]}
        if wrong_name: pool[100] = "different_service"
        ascii_index = bytearray(struct.pack("<I", len(pool))); ascii_data = bytearray()
        for key, value in pool.items():
            raw = value.encode("ascii")
            ascii_index += struct.pack("<II", len(ascii_data), key)
            ascii_data += struct.pack("<I", len(raw)) + raw
        service_names = {ids[0]: 100 + index for index, ids in enumerate(source._INDEXED_SERVICES.values())}
        database = bytearray(); entries = []; pins = {}
        for oid, (kind, _) in source._RECORD_SOURCES.items():
            data = bytearray(55 if kind == 190 else 16)
            struct.pack_into("<H", data, 0, kind)
            if kind == 190: struct.pack_into("<I", data, 51, service_names[oid])
            pins[oid] = (kind, hashlib.sha256(data).hexdigest())
            if oid == missing: continue
            compressed = zlib.compress(bytes(data)); offset = len(database)
            database += compressed
            if bad_offset and oid == 1009516691: offset += 1
            entries.append((struct.pack("<I", oid), struct.pack("<IBB", offset, len(compressed), len(data))))
        files = {"database": bytes(database), "key_file": page(0, [MAGIC, *sorted(entries)], 1) + page(255, []),
                 "ascii_index_gz": gzip.compress(bytes(ascii_index)), "ascii_data_gz": gzip.compress(bytes(ascii_data))}
        return files, pins

    def resolve_fixture(self, reader, files, pins, key=KEY):
        with patch.dict(source._DATABASE_SOURCES, {k: hashlib.sha256(v).hexdigest() for k, v in files.items()}), \
                patch.dict(source._RECORD_SOURCES, pins):
            return reader.resolve_source_references(key, **files)

    def test_indexed_bindings_require_all_records_and_preserve_exact_role_links(self):
        reader = self.reader(); files, pins = self.source_database()
        result = self.resolve_fixture(reader, files, pins)
        self.assertEqual(set(result), set(SERVICES))
        for key, value in result.items():
            self.assertEqual(value.service_name, SERVICES[key])
            self.assertEqual((value.service_object_id, value.request_object_id, value.positive_response_object_id),
                             source._INDEXED_SERVICES[key])
            self.assertEqual((value.document, value.document_id), ("0.0.0@PSM.bv", 0x78d12547))
            with self.assertRaises(FrozenInstanceError): value.request_object_id = 1
            self.assertFalse(hasattr(value, "request_payload"))
            self.assertFalse(hasattr(value, "execution_enabled"))
        result.clear()
        self.assertEqual(len(self.resolve_fixture(reader, files, pins)), 3)

    def test_every_source_must_match_before_any_database_decoding(self):
        reader = self.reader(); files, pins = self.source_database()
        with patch.dict(source._DATABASE_SOURCES, {k: hashlib.sha256(v).hexdigest() for k, v in files.items()}):
            for key in files:
                for value in (files[key] + b"changed", None, bytearray(files[key])):
                    changed = {**files, key: value}
                    with self.subTest(key=key), patch.object(source, "inflated") as decode, self.assertRaisesRegex(ValueError, "source-fingerprint"):
                        reader.resolve_source_references(KEY, **changed)
                    decode.assert_not_called()

    def test_other_access_key_is_rejected_before_reading_or_decoding_records(self):
        reader = self.reader()
        with patch.object(source, "inflated") as decode, self.assertRaisesRegex(ValueError, "access-key-unmatched"):
            reader.resolve_source_references(KEY.replace("PSM_a", "PSM_b"), database=b"", key_file=b"",
                                            ascii_index_gz=b"", ascii_data_gz=b"")
        decode.assert_not_called()

    def test_missing_message_wrong_index_offset_and_name_mismatch_are_not_partial_success(self):
        reader = self.reader()
        for changes in ({"missing": 1185857051}, {"bad_offset": True}, {"wrong_name": True}):
            files, pins = self.source_database(**changes)
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                self.resolve_fixture(reader, files, pins)

    def test_record_content_or_type_drift_cannot_reuse_a_known_object_number(self):
        reader = self.reader(); files, pins = self.source_database()
        first = next(iter(pins))
        for changed in ((pins[first][0], "0" * 64), (120, pins[first][1])):
            with self.subTest(changed=changed), self.assertRaisesRegex(ValueError, "record-binding"):
                self.resolve_fixture(reader, files, {**pins, first: changed})


if __name__ == "__main__":
    unittest.main()
