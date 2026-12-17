"""Resolve the three PSM service aliases from the retained factory table.

This binds names only. A matching database access key does not qualify vehicle
identity, session/access, request serialization, transport or safe termination.
No library, script, diagnostic application or vehicle operation is executed.
"""
from __future__ import annotations

import hashlib
import struct
from dataclasses import dataclass

from .piwis_database import inflated, records, string_table
from .piwis_key_index import bind_frames, key_index
from .piwis_psm_flow import FLOW_SHA256
from .piwis_research import xml


SERVICE_MAP_SHA256 = "f85e54990d984495f95be6ec3057776cb634ada86b7a38b2e27f82e030070aa2"
MAP_READER_CLASS_SHA256 = "992617493fc236e0c66ca97957d91ea7a1b960589cf7317624a159768f01aa9f"
_NS = "{odxdiffer.xml.pidt.dsa.de}"
_CTS = "CTc_X9Q40DFJ41TL5C81D8BB"
_ACCESS_PATTERN = "[Protocol]CAN_D_Gx.[FunctionalGroup]FunctionalGroupUDS.[EcuBaseVariant]PSM.[EcuVariant]PSM_a.*"
_SERVICE_KEYS = frozenset(("RollenmodusStartRoutine", "RollenmodusRequestRoutineResults", "RollenmodusStopRoutine"))
_MARKER = "[EcuVariant]"
_JAVA_LINE_TERMINATORS = frozenset(("\n", "\r", "\x85", "\u2028", "\u2029"))
_DATABASE_SOURCES = {
    "database": "f7ad150df00ca4223f489725377665b254b6543527b6dc8d1199632a58f22d11",
    "key_file": "4528b8e56c763ec800cc2b96899747517d9a3903b01c069bb6a494ea885ff56f",
    "ascii_index_gz": "2f131c39f339cf229b60332b717e29d921aecb15498de04c13be5ca58248cc1e",
    "ascii_data_gz": "20531151882ea4f97dcaad406ebc28034f2874346686f7f7ccb8706cebab69f8",
}
# Same-library native prefix/reference readers independently linked these nine
# indexed records. No prelude, collection factory or complete service loader is
# inferred from this map. Every original record is checked before returning it.
_INDEXED_SERVICES = {
    "RollenmodusStartRoutine": (1009516691, 1508367939, 387163695),
    "RollenmodusStopRoutine": (1009516696, 954568283, 1115818183),
    "RollenmodusRequestRoutineResults": (1009516724, 1432821551, 1185857051),
}
_RECORD_SOURCES = {
    1009516691: (190, "ace677b2a0f2b6b7126fe4c931953e5ffff3479e894360383e024876c3bb3423"),
    1009516696: (190, "d9d6fa94dfe2173a2e99aee30629e6525f1e2bba35f0b422cd3e655fc1d61da9"),
    1009516724: (190, "df15f4790cdcfa7fd2cf1111095391784f66984b80e24855c61cf5bb7dcf3937"),
    1508367939: (120, "7a40b749898e3eb763f54316b2f1f226b1ceac94a64052eb545c4628043d6baf"),
    954568283: (120, "344331bf398218b108b8b068bcd11b7a5e1109c0b00ce1c3876002bbef4ea225"),
    1432821551: (120, "754da89a6467099200e5f6decf5b50ceb02a038ebb8f863ba6f71cc4d061f137"),
    387163695: (145, "52d2bc1535ff2c1da3eaedef86136e6d51bff811877b5482e47bacab8938eb17"),
    1115818183: (145, "5f06ee5cafc60e712ba527b0fdf53cd6a09f1624c0cc36580aff9d8a3c740994"),
    1185857051: (145, "833141ac06f18228b1886f9f6ea3ff46f9db4953480bc1edeeb56ccb03a0ace2"),
}


@dataclass(frozen=True)
class PsmRollerServiceReferences:
    service_name: str
    document: str
    document_id: int
    service_object_id: int
    request_object_id: int
    positive_response_object_id: int


class PsmRollerSourceServices:
    """Read the complete pinned PSM sequence, then match the source access key.

    The original CTSServiceMap normalizes the part before the first EcuVariant
    marker and matches the part after the last marker against the table's Java
    regex. All three retained PSM entries have the same fixed PSM_a.* pattern;
    there is no arbitrary regex translation or fallback to another sequence.
    The original returns an empty map when nothing matches; this helper rejects
    that result explicitly. It never treats it as an executable maintenance job.
    """

    def __init__(self, service_table: bytes, *, workflow: bytes, reader_class: bytes):
        for raw, expected in ((service_table, SERVICE_MAP_SHA256), (workflow, FLOW_SHA256),
                              (reader_class, MAP_READER_CLASS_SHA256)):
            if type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != expected:
                raise ValueError("psm-service-map-source-fingerprint")
        root = xml(service_table)
        if root.tag != _NS + "diff-content":
            raise ValueError("psm-service-map-root")
        sequences = [seq for seq in root.findall(_NS + "test-sequences/" + _NS + "test-sequence")
                     if seq.findtext(_NS + "definition/" + _NS + "identifier") == _CTS]
        if len(sequences) != 1:
            raise ValueError("psm-service-map-sequence")
        references = sequences[0].findall(_NS + "references/" + _NS + "element-reference")
        self._services = {}
        for reference in references:
            info = reference.findall(_NS + "tool-infos/" + _NS + "tool-info")
            # The original reader consumes toolInfo[0].value; do not search
            # later entries for a convenient key or infer a name from a label.
            key = info[0].findtext(_NS + "value") if info else None
            name = reference.findtext(_NS + "short-name")
            if (reference.get("type") != "SERVICE" or reference.findtext(_NS + "result") != "UNCHANGED"
                    or reference.findtext(_NS + "access-key") != _ACCESS_PATTERN
                    or key not in _SERVICE_KEYS or key in self._services or type(name) is not str or not name):
                raise ValueError("psm-service-map-reference")
            self._services[key] = name
        if len(references) != 3 or set(self._services) != _SERVICE_KEYS:
            raise ValueError("psm-service-map-incomplete")

    def resolve_access_key(self, database_access_key: str) -> dict[str, str]:
        if type(database_access_key) is not str or not database_access_key or len(database_access_key) > 4096:
            raise ValueError("psm-service-map-access-key-invalid")
        # String.matches("PSM_a.*") excludes Java's five line terminators.
        # Prefix/suffix operations below retain the source reader's marker
        # ordering, exact case, delimiters and complete base-path comparison.
        if _MARKER not in database_access_key or any(c in _JAVA_LINE_TERMINATORS for c in database_access_key):
            raise ValueError("psm-service-map-access-key-unmatched")
        base = database_access_key.split(_MARKER, 1)[0]
        variant = database_access_key.rsplit(_MARKER, 1)[1]
        if base != _ACCESS_PATTERN.split(_MARKER, 1)[0] or not variant.startswith("PSM_a"):
            raise ValueError("psm-service-map-access-key-unmatched")
        return dict(self._services)

    def resolve_source_references(self, database_access_key: str, *, database: bytes,
                                  key_file: bytes, ascii_index_gz: bytes,
                                  ascii_data_gz: bytes) -> dict[str, PsmRollerServiceReferences]:
        """Bind names to the pinned PSM objects and their source message links.

        The independent PBL/tree and zlib readers check the complete index,
        offsets, both lengths and frame coverage. The source communication
        header's final AString field is checked against the sequence's name.
        These are base-library references. Selected-variant inheritance,
        overrides and exclusions are not resolved here. They are not complete
        messages, current vehicle identity or a qualified maintenance recipe.
        """
        names = self.resolve_access_key(database_access_key)
        for name, raw in (("database", database), ("key_file", key_file),
                          ("ascii_index_gz", ascii_index_gz), ("ascii_data_gz", ascii_data_gz)):
            if type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != _DATABASE_SOURCES[name]:
                raise ValueError("psm-service-record-source-fingerprint:" + name)
        strings = string_table(inflated(ascii_index_gz), inflated(ascii_data_gz))
        frames = []
        for frame in records(database):
            raw = frame["data"]
            if len(raw) < 2:
                raise ValueError("psm-service-record-missing-type")
            frames.append({"sourceOffset": frame["sourceOffset"], "compressedBytes": frame["compressedBytes"],
                           "decompressedBytes": len(raw), "recordSha256": hashlib.sha256(raw).hexdigest(),
                           "recordType": struct.unpack_from("<H", raw)[0], "record": raw})
        bound = bind_frames(key_index(key_file), frames)
        for object_id, (kind, digest) in _RECORD_SOURCES.items():
            row = bound.get(object_id)
            if row is None or row["recordType"] != kind or row["recordSha256"] != digest:
                raise ValueError("psm-service-record-binding")
        result = {}
        for key, (service, request, response) in _INDEXED_SERVICES.items():
            # The six communication-header fields at offset 31 were read by
            # the original loader into +30,+34,+38,+20,+24,+28 respectively.
            # Compare that final AString slot, not record bytes 2..6. The
            # complete native get-by-name/service loader remains unqualified.
            raw = bound[service]["record"]
            if len(raw) < 55:
                raise ValueError("psm-service-record-header-length")
            short_name_id = struct.unpack_from("<I", raw, 51)[0]
            if strings.get(short_name_id, {}).get("text") != names[key]:
                raise ValueError("psm-service-record-name-mismatch")
            result[key] = PsmRollerServiceReferences(names[key], "0.0.0@PSM.bv", 0x78d12547,
                                                     service, request, response)
        return result
