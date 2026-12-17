"""Synthetic indexed databases exercise selection, not vehicle applicability."""
import gzip
import hashlib
import struct
import unittest
import zlib
from contextlib import ExitStack
from dataclasses import FrozenInstanceError
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_layers as layer
from scripts.diagnostics import piwis_psm_services as service
from scripts.diagnostics.piwis_database import records
from scripts.diagnostics.tests.test_piwis_key_index import page, MAGIC
from scripts.diagnostics.tests import test_piwis_psm_services as service_test

SERVICES = service_test.SERVICES


def digest(raw):
    return hashlib.sha256(raw).hexdigest()


def fixture(change=None):
    helper = service_test.PiwisPsmServiceTests()
    aliases = helper.reader()
    files, service_pins = helper.source_database()
    names = {100: SERVICES["RollenmodusStartRoutine"], 101: SERVICES["RollenmodusStopRoutine"],
             102: SERVICES["RollenmodusRequestRoutineResults"]}
    ids = {name: key for key, name in names.items()}

    def name(value):
        if value is None:
            return struct.pack("<I", 0)
        if value not in ids:
            ids[value] = max(names) + 1
            names[ids[value]] = value
        return struct.pack("<I", ids[value])

    def vector(values):
        return struct.pack("<H", len(values)) + b"".join(name(v) for v in values)

    base_refs = [("unrelated", 1234, 0x78d12547, (None, "unrelated"), 0, 0x499, None)]
    roles = {"RollenmodusStartRoutine": "ROUTINE_START", "RollenmodusStopRoutine": "ROUTINE_STOP",
             "RollenmodusRequestRoutineResults": "ROUTINE_RESULT"}
    for key, value in SERVICES.items():
        base_refs.append((value, service._INDEXED_SERVICES[key][0], 0x78d12547, (roles[key], value), 8, 0x499, None))
    specs = {}
    for (pool, value), (oid, _, _) in layer._LAYERS.items():
        if pool == layer._PSM:
            parents = (layer._GROUP,) if value == "PSM" else (layer._PSM,)
        elif pool == layer._GROUP:
            parents = (layer._PROTOCOL,)
        elif pool == layer._PROTOCOL:
            parents = (layer._SHARED,)
        else:
            parents = ()
        specs[(pool, value)] = dict(oid=oid, own=list(base_refs) if value == "PSM" else [], parents=parents,
                                   shared=(layer._SHARED,) if pool == layer._PROTOCOL else (),
                                   exclusions={p: () for p in parents}, header_name=value)
    if change:
        change(specs)
    layer_pins, rows = {}, {p: [] for p in layer._POOLS}
    # Existing service fixture's PBL and service names are retained.
    for original, oid in zip(records(files["database"]), service._RECORD_SOURCES, strict=True):
        rows[layer._PSM].append((oid, original["data"]))
    for (pool, value), spec in specs.items():
        raw = bytearray(struct.pack("<H", 0x31) + name(spec["header_name"])); ranges = []
        start = len(raw); raw += struct.pack("<H", len(spec["own"]))
        for short_name, oid, doc, attrs, number, kind, filters in spec["own"]:
            raw += name(short_name) + struct.pack("<II", oid, doc) + bytes([len(attrs)])
            raw += b"".join(name(a) for a in attrs) + struct.pack("<BHB", number, kind, filters is not None)
            if filters is not None:
                raw += vector(filters)
        ranges.append((start, len(raw)))
        for field in ("parents", "shared"):
            start = len(raw); raw += vector(spec[field]); ranges.append((start, len(raw)))
        start = len(raw); raw += struct.pack("<H", len(spec["exclusions"]))
        for parent, values in spec["exclusions"].items():
            raw += name(parent) + vector(values)
        ranges.append((start, len(raw)))
        rows[pool].append((spec["oid"], bytes(raw)))
        layer_pins[(pool, value)] = spec["oid"], digest(raw), tuple(ranges)
    pools = {}
    for pool, values in rows.items():
        database = bytearray(); index = []
        for oid, raw in values:
            compressed = zlib.compress(raw); offset = len(database); database += compressed
            index.append((struct.pack("<I", oid), struct.pack("<IBB", offset, len(compressed), len(raw))))
        pools[pool] = bytes(database), page(0, [MAGIC, *sorted(index)], 1) + page(255, [])
    ascii_index = bytearray(struct.pack("<I", len(names))); ascii_data = bytearray()
    for key, value in names.items():
        raw = value.encode("ascii"); ascii_index += struct.pack("<II", len(ascii_data), key)
        ascii_data += struct.pack("<I", len(raw)) + raw
    strings = dict(ascii_index_gz=gzip.compress(bytes(ascii_index)), ascii_data_gz=gzip.compress(bytes(ascii_data)))
    files = dict(database=pools[layer._PSM][0], key_file=pools[layer._PSM][1], **strings)
    return aliases, pools, strings, files, layer_pins, service_pins


class PiwisPsmLayerTests(unittest.TestCase):
    def load(self, change=None):
        aliases, pools, strings, files, layer_pins, service_pins = fixture(change)
        stack = ExitStack()
        self.addCleanup(stack.close)
        stack.enter_context(patch.dict(layer._POOLS, {p: tuple(digest(v) for v in pair) for p, pair in pools.items()}))
        stack.enter_context(patch.dict(layer._STRINGS, {k: digest(v) for k, v in strings.items()}))
        stack.enter_context(patch.dict(layer._LAYERS, layer_pins))
        stack.enter_context(patch.dict(service._DATABASE_SOURCES, {k: digest(v) for k, v in files.items()}))
        stack.enter_context(patch.dict(service._RECORD_SOURCES, service_pins))
        reader = layer.PsmRollerSourceLayers(pools=pools, **strings)
        return reader, aliases, pools, strings

    def resolve(self, reader, aliases, variant="PSM_a2"):
        return reader.resolve_source_references(layer._PREFIX + variant, services=aliases)

    def test_all_eight_exact_variants_resolve_three_immutable_named_references(self):
        reader, aliases, _, _ = self.load()
        for pool, variant in layer._LAYERS:
            if pool != layer._PSM or variant == "PSM":
                continue
            result = self.resolve(reader, aliases, variant)
            self.assertEqual(result.variant, variant)
            self.assertEqual(result.variant_object_id, layer._LAYERS[(pool, variant)][0])
            self.assertEqual({k: r.service_name for k, r in result.services}, SERVICES)
            self.assertFalse(hasattr(result, "request_payload"))
            with self.assertRaises(FrozenInstanceError):
                result.variant = "changed"

    def test_broad_source_regex_does_not_qualify_unknown_or_noncanonical_variant(self):
        reader, aliases, _, _ = self.load()
        for suffix in ("PSM", "PSM_a", "PSM_a999", "PSM_a2 ", "PSM_a2\n", "PSM_a2[EcuVariant]PSM_a2"):
            with self.subTest(suffix=suffix), self.assertRaises(ValueError):
                self.resolve(reader, aliases, suffix)
        for key in (None, b"key", "PSM_a2", layer._PREFIX.replace("CAN_D_Gx", "DoIP_ISO13400_1") + "PSM_a2"):
            with self.subTest(key=key), self.assertRaises(ValueError):
                reader.resolve_source_references(key, services=aliases)

    def test_child_override_and_ancestor_collision_are_not_resolved_by_guessed_precedence(self):
        for key in ((layer._PSM, "PSM_a2"), (layer._GROUP, "FunctionalGroupUDS"),
                    (layer._PROTOCOL, "CAN_D_Gx"), (layer._SHARED, "ES_Data_Lib")):
            def change(specs):
                specs[key]["own"] = list(specs[(layer._PSM, "PSM")]["own"])
            reader, aliases, _, _ = self.load(change)
            with self.subTest(key=key), self.assertRaisesRegex(ValueError, "collision"):
                self.resolve(reader, aliases)

    def test_any_selected_parent_exclusion_or_missing_map_rejects_all_services(self):
        for key in ((layer._PSM, "PSM_a2"), (layer._PSM, "PSM"), (layer._GROUP, "FunctionalGroupUDS"),
                    (layer._PROTOCOL, "CAN_D_Gx")):
            for missing in (False, True):
                def change(specs):
                    spec = specs[key]
                    spec["exclusions"] = {} if missing else {spec["parents"][0]: (next(iter(SERVICES.values())),)}
                reader, aliases, _, _ = self.load(change)
                with self.subTest(key=key, missing=missing), self.assertRaisesRegex(ValueError, "excluded-or-unresolved"):
                    self.resolve(reader, aliases)

    def test_service_role_type_document_flags_and_optional_filter_must_match(self):
        name = SERVICES["RollenmodusStartRoutine"]
        for index, value in ((1, 123), (2, 123), (3, ("wrong",)), (3, ("WRONG_ROLE", name)),
                             (3, (None, name)), (4, 0), (5, 0xCAD), (6, ("filter",))):
            def change(specs):
                own = specs[(layer._PSM, "PSM")]["own"]; first = list(own[1]); first[index] = value; own[1] = tuple(first)
            reader, aliases, _, _ = self.load(change)
            with self.subTest(index=index), self.assertRaisesRegex(ValueError, "service-reference"):
                self.resolve(reader, aliases)

    def test_missing_service_or_duplicate_own_name_cannot_return_partial_selection(self):
        reader, aliases, _, _ = self.load(lambda specs: specs[(layer._PSM, "PSM")]["own"].pop(1))
        with self.assertRaisesRegex(ValueError, "service-reference"):
            self.resolve(reader, aliases)
        def duplicate(specs):
            own = specs[(layer._PSM, "PSM")]["own"]
            own.append(own[1])
        with self.assertRaisesRegex(ValueError, "map-duplicate"):
            self.load(duplicate)

    def test_parent_or_shared_chain_change_is_rejected(self):
        for key in layer._LAYERS:
            if key[0] == layer._PSM and key[1] not in ("PSM", "PSM_a2"):
                continue
            for field in ("parents", "shared"):
                def change(specs):
                    specs[key][field] = ("foreign-pool",)
                reader, aliases, _, _ = self.load(change)
                with self.subTest(key=key, field=field), self.assertRaisesRegex(ValueError, "parent-chain"):
                    self.resolve(reader, aliases)

    def test_missing_pool_or_source_change_rejects_before_decoding(self):
        _, _, pools, strings = self.load()
        cases = [{k: v for k, v in pools.items() if k != layer._SHARED}]
        for pool, pair in pools.items():
            for index in (0, 1):
                changed = list(pair); changed[index] += b"changed"; cases.append({**pools, pool: tuple(changed)})
        for changed in cases:
            with self.subTest(changed=tuple(changed)), patch.object(layer, "inflated") as decode, self.assertRaises(ValueError):
                layer.PsmRollerSourceLayers(pools=changed, **strings)
            decode.assert_not_called()
        for key in strings:
            with patch.object(layer, "inflated") as decode, self.assertRaisesRegex(ValueError, "string-source"):
                layer.PsmRollerSourceLayers(pools=pools, **{**strings, key: strings[key] + b"changed"})
            decode.assert_not_called()

    def test_record_name_hash_and_slice_drift_fail_closed(self):
        with self.assertRaisesRegex(ValueError, "name-mismatch"):
            self.load(lambda specs: specs[(layer._PSM, "PSM_a2")].update(header_name="foreign"))
        reader, _, pools, strings = self.load()
        key = (layer._PSM, "PSM_a2"); oid, sha, ranges = layer._LAYERS[key]
        for replacement, reason in (((oid, "0" * 64, ranges), "record-binding"),
                                    ((oid, sha, (ranges[0], (0, 999999), *ranges[2:])), "field-bounds"),
                                    ((oid, sha, ((ranges[0][0], ranges[0][1] + 1), *ranges[1:])), "unconsumed")):
            with patch.dict(layer._LAYERS, {key: replacement}), self.subTest(reason=reason), self.assertRaisesRegex(ValueError, reason):
                layer.PsmRollerSourceLayers(pools=pools, **strings)
        self.assertEqual(len(reader._layers), 12)


if __name__ == "__main__":
    unittest.main()
