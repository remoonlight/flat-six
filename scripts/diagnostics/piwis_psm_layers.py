"""Source-only PSM layer selection for the retained CAN_D_Gx branch.

Hash-pinned slices decode own references, parents and service exclusions. This
is not a complete layer loader or runtime protocol/vehicle selection. It never
creates messages, a transport, or an executable maintenance recipe.
"""
from __future__ import annotations

import hashlib
import struct
from dataclasses import dataclass

from .piwis_database import inflated, records, string_table
from .piwis_key_index import bind_frames, key_index
from .piwis_psm_services import PsmRollerServiceReferences, PsmRollerSourceServices

_PSM = "0.0.0@PSM.bv"
_GROUP = "0.0.0@FunctionalGroupUDS.fg"
_PROTOCOL = "0.0.0@CAN_D_Gx.pr"
_SHARED = "0.0.0@ES_Data_Lib.sd"
_PREFIX = "[Protocol]CAN_D_Gx.[FunctionalGroup]FunctionalGroupUDS.[EcuBaseVariant]PSM.[EcuVariant]"
_STRINGS = {
    "ascii_index_gz": "2f131c39f339cf229b60332b717e29d921aecb15498de04c13be5ca58248cc1e",
    "ascii_data_gz": "20531151882ea4f97dcaad406ebc28034f2874346686f7f7ccb8706cebab69f8",
}

# Original DbLayerData::load +0xa0 / +0x1a8 / +0x1c0 / +0x1f8 fields.
# Fixed ranges are usable only after the complete pool/index and layer hashes
# match. Uninterpreted fields between these ranges are not qualified here.
_POOLS = {
    '0.0.0@PSM.bv': (
        'f7ad150df00ca4223f489725377665b254b6543527b6dc8d1199632a58f22d11',
        '4528b8e56c763ec800cc2b96899747517d9a3903b01c069bb6a494ea885ff56f',
    ),
    '0.0.0@FunctionalGroupUDS.fg': (
        '85aab0c95470cc4e54424570e8c28d1b35d2b0c9fa2b08543b3b22ae2d7279b6',
        '79be37c32eddd5ab4d9a776d9dcf04bf15473a21852b09fdb7bd7d1f3a55e217',
    ),
    '0.0.0@CAN_D_Gx.pr': (
        'a88c0dd2e6ae88786eb815825c31d08874007876c26026b74f2e1aa88d83fe39',
        '9f9edb407a3623d51f3533b90e4adcea66a170626aaa100e987177bef803337b',
    ),
    '0.0.0@ES_Data_Lib.sd': (
        '1cd121ca639acf218d3b4301f8c2d2ce8b128daa9d6988c77348814da68296a5',
        '73bfd94ef59553e1a64adf470af278ba5f54d00a9ef7231ae16215f186c6f7e5',
    ),
}

_LAYERS = {
    ('0.0.0@PSM.bv', 'PSM_a2_7_CS'): (
        999343105,
        'd5bc4f2d158cf088510259367e8eadefaf734d6390b652d074802ee10da42c39',
        ((32, 759), (1694, 1700), (1700, 1702), (1718, 1754)),
    ),
    ('0.0.0@PSM.bv', 'PSM_a2_1'): (
        1412083302,
        'e942fb4de27c0db3562e321e0e861797a6e52aef5b13af8ec14d020e896b3a05',
        ((32, 759), (1910, 1916), (1916, 1918), (1934, 1970)),
    ),
    ('0.0.0@PSM.bv', 'PSM_a2_2'): (
        1412083303,
        '27cbb50f53977017bdd3d3ebbce825a1aa2ec8d801ed03db565c375c6d4c8ad7',
        ((32, 734), (1749, 1755), (1755, 1757), (1773, 1809)),
    ),
    ('0.0.0@PSM.bv', 'PSM_a2_3'): (
        1412083304,
        'f0db591e7d97550b83fd1ae0a885b94a30b82264820fb13caa0e8386f7bc4923',
        ((32, 809), (2116, 2122), (2122, 2124), (2140, 2176)),
    ),
    ('0.0.0@PSM.bv', 'PSM_a2_5'): (
        1412083306,
        'f2dc26bc82103eef67ce162b3951b7342f2f97bb6ba6abe8e1e700b18ba81ad9',
        ((32, 759), (1658, 1664), (1664, 1666), (1682, 1718)),
    ),
    ('0.0.0@PSM.bv', 'PSM_a2_6'): (
        1412083307,
        '24f5e4855c8e9a77abbc42a2d249d2e755eb01fae70beed7626b139217dcbb47',
        ((32, 759), (1658, 1664), (1664, 1666), (1682, 1718)),
    ),
    ('0.0.0@PSM.bv', 'PSM_a1'): (
        437103733,
        '1e649df9dd7c55f3bbf84e53f3f666201577a3c38416e56751ef78a94964877f',
        ((32, 509), (1378, 1384), (1384, 1386), (1402, 1438)),
    ),
    ('0.0.0@PSM.bv', 'PSM_a2'): (
        437103734,
        '80565fbea7c2771c407e4c70b6f766fb71e835843b34bc2b0a3565ce1da935d5',
        ((32, 684), (1653, 1659), (1659, 1661), (1677, 1713)),
    ),
    ('0.0.0@PSM.bv', 'PSM'): (
        1756020418,
        '52cfc12e09de662c02842b43216425ba18b6b4b140504f918307b58f07e07013',
        ((32, 2984), (10513, 10519), (10519, 10521), (10537, 10545)),
    ),
    ('0.0.0@FunctionalGroupUDS.fg', 'FunctionalGroupUDS'): (
        1756020418,
        '9f3f452ede072671d7e375f32bfde52e8bacfaab1b7452115df4831c09e50ccd',
        ((32, 1984), (3468, 3502), (3502, 3504), (3604, 3654)),
    ),
    ('0.0.0@CAN_D_Gx.pr', 'CAN_D_Gx'): (
        1756020418,
        '909ae4dd0d6102c9e3a43eeaf2910bad9ba997dd95c7e390cbfe1a1a74f70a45',
        ((24, 26), (48, 54), (54, 60), (76, 84)),
    ),
    ('0.0.0@ES_Data_Lib.sd', 'ES_Data_Lib'): (
        1756020418,
        'e48db2ade11ddb6a788d97a9956a8b8b2841830268da13d1a3b3fd5d705e384f',
        ((24, 26), (60, 62), (62, 64), (68, 70)),
    ),
}


@dataclass(frozen=True)
class _Reference:
    object_id: int
    document_id: int
    attributes: tuple[str | None, ...]
    number: int
    object_type: int
    filters: tuple[str, ...] | None


@dataclass(frozen=True)
class _Layer:
    name: str
    object_id: int
    own: tuple[tuple[str, _Reference], ...]
    parents: tuple[str, ...]
    shared: tuple[str, ...]
    exclusions: tuple[tuple[str, tuple[str, ...]], ...]


@dataclass(frozen=True)
class PsmRollerLayerReferences:
    database_access_key: str
    variant: str
    variant_object_id: int
    # References retain CTS variable names. Returning immutable pairs prevents
    # callers from changing the cached source interpretation.
    services: tuple[tuple[str, PsmRollerServiceReferences], ...]


class _Slice:
    def __init__(self, raw, bounds, strings):
        begin, end = bounds
        if not 0 <= begin <= end <= len(raw):
            raise ValueError("psm-layer-field-bounds")
        self.raw, self.at, self.strings = raw[begin:end], 0, strings

    def number(self, size):
        if self.at + size > len(self.raw):
            raise ValueError("psm-layer-field-truncated")
        value = int.from_bytes(self.raw[self.at:self.at + size], "little")
        self.at += size
        return value

    def name(self, nullable=False):
        key = self.number(4)
        if nullable and key == 0:
            return None
        value = self.strings.get(key, {}).get("text")
        if type(value) is not str or not value:
            raise ValueError("psm-layer-string-unresolved")
        return value

    def vector(self):
        count = self.number(2)
        if count > 4096:
            raise ValueError("psm-layer-vector-count")
        return tuple(self.name() for _ in range(count))

    def unique(self, values):
        if len({row[0] for row in values}) != len(values):
            raise ValueError("psm-layer-map-duplicate")
        return tuple(values)

    def references(self):
        count = self.number(2)
        if count > 4096:
            raise ValueError("psm-layer-reference-count")
        values = []
        for _ in range(count):
            name = self.name()
            object_id, document_id = self.number(4), self.number(4)
            attributes = tuple(self.name(nullable=True) for _ in range(self.number(1)))
            number, kind, flag = self.number(1), self.number(2), self.number(1)
            if flag not in (0, 1):
                raise ValueError("psm-layer-reference-filter-flag")
            values.append((name, _Reference(object_id, document_id, attributes, number, kind,
                                            self.vector() if flag else None)))
        return self.unique(values)

    def exclusions(self):
        count = self.number(2)
        if count > 4096:
            raise ValueError("psm-layer-exclusion-count")
        return self.unique([(self.name(), self.vector()) for _ in range(count)])

    def finish(self, value):
        if self.at != len(self.raw):
            raise ValueError("psm-layer-field-unconsumed")
        return value


def _read_layer(raw, name, object_id, ranges, strings):
    if len(raw) < 6 or struct.unpack_from("<H", raw)[0] != 0x31:
        raise ValueError("psm-layer-record-type")
    if strings.get(struct.unpack_from("<I", raw, 2)[0], {}).get("text") != name:
        raise ValueError("psm-layer-name-mismatch")
    values = []
    for bounds, method in zip(ranges, ("references", "vector", "vector", "exclusions"), strict=True):
        field = _Slice(raw, bounds, strings)
        values.append(field.finish(getattr(field, method)()))
    return _Layer(name, object_id, *values)


class PsmRollerSourceLayers:
    """Resolve three source service references for eight exact PSM variants.

    The CTS alias reader deliberately retains the source's broad Java pattern.
    This layer reader requires a single canonical key and a retained variant;
    an unknown name cannot inherit qualification from that pattern. Only the
    CAN_D_Gx source branch is inspected. The complete native location loader,
    runtime parent choice, ECU identity and service client remain unqualified.
    """

    def __init__(self, *, pools: dict[str, tuple[bytes, bytes]], ascii_index_gz: bytes,
                 ascii_data_gz: bytes):
        if type(pools) is not dict or set(pools) != set(_POOLS):
            raise ValueError("psm-layer-pools-incomplete")
        for pool, expected in _POOLS.items():
            value = pools[pool]
            if type(value) is not tuple or len(value) != 2 or any(
                    type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != digest
                    for raw, digest in zip(value, expected, strict=True)):
                raise ValueError("psm-layer-pool-source-fingerprint:" + pool)
        # The service reader also checks these files. Check them before any
        # decompression here, so invalid strings never enter the layer decoder.
        for raw, digest in ((ascii_index_gz, _STRINGS["ascii_index_gz"]),
                            (ascii_data_gz, _STRINGS["ascii_data_gz"])):
            if type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != digest:
                raise ValueError("psm-layer-string-source-fingerprint")
        strings = string_table(inflated(ascii_index_gz), inflated(ascii_data_gz))
        layers = {}
        for pool, (database, index) in pools.items():
            frames = []
            for row in records(database):
                raw = row["data"]
                if len(raw) < 2:
                    raise ValueError("psm-layer-record-missing-type")
                frames.append({"sourceOffset": row["sourceOffset"], "compressedBytes": row["compressedBytes"],
                               "decompressedBytes": len(raw), "recordSha256": hashlib.sha256(raw).hexdigest(),
                               "recordType": struct.unpack_from("<H", raw)[0], "record": raw})
            bound = bind_frames(key_index(index), frames)
            for (layer_pool, name), (oid, digest, ranges) in _LAYERS.items():
                if layer_pool != pool:
                    continue
                row = bound.get(oid)
                if row is None or row["recordSha256"] != digest:
                    raise ValueError("psm-layer-record-binding")
                layers[(pool, name)] = _read_layer(row["record"], name, oid, ranges, strings)
        self._layers, self._pools = layers, dict(pools)
        self._ascii_index, self._ascii_data = ascii_index_gz, ascii_data_gz

    def resolve_source_references(self, database_access_key: str, *, services: PsmRollerSourceServices
                                  ) -> PsmRollerLayerReferences:
        if type(database_access_key) is not str or not database_access_key.startswith(_PREFIX):
            raise ValueError("psm-layer-access-key")
        variant = database_access_key[len(_PREFIX):]
        selected = self._layers.get((_PSM, variant))
        if selected is None or variant == "PSM":
            raise ValueError("psm-layer-variant-unavailable")
        base = self._layers[(_PSM, "PSM")]
        group = self._layers[(_GROUP, "FunctionalGroupUDS")]
        protocol = self._layers[(_PROTOCOL, "CAN_D_Gx")]
        shared = self._layers[(_SHARED, "ES_Data_Lib")]
        if (selected.parents != (_PSM,) or selected.shared or base.parents != (_GROUP,) or base.shared
                or _PROTOCOL not in group.parents or group.shared or protocol.parents != (_SHARED,)
                or protocol.shared != (_SHARED,) or shared.parents or shared.shared):
            raise ValueError("psm-layer-parent-chain")
        database, index = self._pools[_PSM]
        references = services.resolve_source_references(database_access_key, database=database, key_file=index,
                                                        ascii_index_gz=self._ascii_index,
                                                        ascii_data_gz=self._ascii_data)
        roles = {"RollenmodusStartRoutine": "ROUTINE_START", "RollenmodusStopRoutine": "ROUTINE_STOP",
                 "RollenmodusRequestRoutineResults": "ROUTINE_RESULT"}
        if set(references) != set(roles):
            raise ValueError("psm-layer-services-incomplete")
        own = dict(base.own)
        for key, reference in references.items():
            name = reference.service_name
            # No merge precedence is guessed: this exact source path has a
            # single owner for these names, no child override, no ancestor
            # collision, no optional per-reference filter and no exclusion.
            if name in dict(selected.own) or any(name in dict(layer.own) for layer in (group, protocol, shared)):
                raise ValueError("psm-layer-service-collision")
            actual = own.get(name)
            if (actual is None or actual.object_id != reference.service_object_id
                    or actual.document_id != reference.document_id or actual.object_type != 0x499
                    or actual.number != 8 or actual.filters is not None or actual.attributes != (roles[key], name)):
                raise ValueError("psm-layer-service-reference")
            for layer, parent in ((selected, _PSM), (base, _GROUP), (group, _PROTOCOL), (protocol, _SHARED)):
                exclusions = dict(layer.exclusions)
                if parent not in exclusions or name in exclusions[parent]:
                    raise ValueError("psm-layer-service-excluded-or-unresolved")
        return PsmRollerLayerReferences(database_access_key, variant, selected.object_id,
                                        tuple(sorted(references.items())))
