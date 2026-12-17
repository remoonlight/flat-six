"""Pinned PSM actual-parameter transfer at the runtime-model boundary.

Only this guide's 131 flat, non-variable bindings are accepted. Inputs are
explicit assignments, not complete callee initialization: absent optional
inputs and untouched OUT fields remain the callee factory's responsibility.
Opaque values retain references; their Java/model setters and screen live
bindings are not qualified here. No child or runtime model is invoked.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import json
from pathlib import Path

from .piwis_compilation import inspect_compilation
from .piwis_flow import description
from .piwis_psm_flow import inspect_psm_flow

_CATALOG_SHA = "fe66e24376599946053d9686e1335086064dcac44f1a21382a6ee24e9d1e96c1"
_CATALOG = Path(__file__).resolve().parents[2] / "data/seed/diagnostics/piwis-psm-call-bindings.v1.json"
_OPAQUE = frozenset(("OBJECT", "L10nText", "L10nMessage", "L10nEcuName", "EcuData",
                     "ActionItem", "BUTTONEVENT", "PIDTApplicationContextHolder", "PidtCLValue"))


@dataclass(frozen=True)
class PsmSourceParameterBinding:
    name: str
    direction: int
    optional: bool
    datatype: str
    kind: str
    field: str | None
    default: str | None


@dataclass(frozen=True)
class PsmSourceCallBinding:
    node_oid: str
    target_oid: str
    parameters: tuple[PsmSourceParameterBinding, ...]


def _validate_value(datatype, value):
    valid = (datatype in _OPAQUE
        or datatype == "BOOLEAN" and type(value) is bool
        or datatype == "INT32" and type(value) is int and -(2**31) <= value < 2**31
        or datatype in ("UNICODE2STRING", "Stringresource") and (value is None or type(value) is str)
        or datatype == "List" and (value is None or type(value) is list)
        or datatype == "Map" and (value is None or type(value) is dict)
        or datatype == "UNICODE2STRING_ARRAY" and (value is None or type(value) is list
            and all(item is None or type(item) is str for item in value)))
    if not valid:
        raise ValueError("psm-call-binding-value-type:" + datatype)


class PsmRollerCallBindings:
    def __init__(self, workflow: bytes, node_runtime: bytes, *, catalog: bytes | None = None):
        inspect_psm_flow(workflow, node_runtime)
        raw = _CATALOG.read_bytes() if catalog is None else catalog
        if type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != _CATALOG_SHA:
            raise ValueError("psm-call-binding-catalog-fingerprint")
        data = json.loads(raw)
        compiled = inspect_compilation(workflow)
        methods = {m["name"]: m for m in compiled["classes"][0]["class"]["methods"]}
        fields = {f["name"] for f in compiled["classes"][0]["class"]["fields"] if not f["access"] & 8}
        targets = {r["nodeOID"]: r["targetOID"] for r in description(compiled)["dependencies"]}
        if (data.get("schemaVersion") != 1 or data.get("kind") != "source-psm-actual-parameter-bindings"
                or data.get("sourceWorkflowSha256") != hashlib.sha256(workflow).hexdigest()
                or data.get("sourceRuntimeSha256") != hashlib.sha256(node_runtime).hexdigest()
                or data.get("executionEnabled") is not False or data.get("liveVerified") is not False):
            raise ValueError("psm-call-binding-source-contract")
        self._calls = {}
        for call in data["calls"]:
            oid, target = call["nodeOID"], call["targetOID"]
            if (oid in self._calls or targets.get(oid) != target
                    or methods.get(oid + "_0", {}).get("codeSha256") != call["parameterMethodSha256"]):
                raise ValueError("psm-call-binding-source-method")
            rows = []
            for p in call["parameters"]:
                kind = p["binding"]
                if (p["path"] or p["variable"] is not False or p["initializesObject"] is not False
                        or p["direction"] not in (1, 2, 3) or type(p["optional"]) is not bool
                        or p["isConstant"] != (kind == "MDefaultValueDescription")):
                    raise ValueError("psm-call-binding-unqualified-shape")
                if kind == "MDataElementDescription":
                    if p["field"] not in fields or p["fieldDatatype"] != p["datatype"]:
                        raise ValueError("psm-call-binding-unqualified-field")
                elif kind == "MNonexistentDataElementDescription":
                    if not p["optional"] or any(p[k] is not None for k in ("field", "fieldDatatype", "defaultValue")):
                        raise ValueError("psm-call-binding-unqualified-absent")
                elif kind == "MDefaultValueDescription":
                    if p["datatype"] != "BOOLEAN" or p["defaultValue"] != "true" or p["field"] != "true":
                        raise ValueError("psm-call-binding-unqualified-constant")
                else:
                    raise ValueError("psm-call-binding-unqualified-kind")
                rows.append(PsmSourceParameterBinding(p["name"], p["direction"], p["optional"],
                    p["datatype"], kind, p["field"], p["defaultValue"]))
            if len({p.name for p in rows}) != len(rows):
                raise ValueError("psm-call-binding-duplicate-formal")
            self._calls[oid] = PsmSourceCallBinding(oid, target, tuple(rows))
        if (len(self._calls) != 19 or set(self._calls) != set(targets)
                or sum(len(c.parameters) for c in self._calls.values()) != 131):
            raise ValueError("psm-call-binding-incomplete")

    @property
    def node_ids(self): return tuple(self._calls)

    def describe(self, node_oid, *, target_oid):
        if type(node_oid) is not str or node_oid not in self._calls or self._calls[node_oid].target_oid != target_oid:
            raise ValueError("psm-call-binding-source-call-required")
        return self._calls[node_oid]

    def inputs(self, node_oid, fields, *, target_oid):
        call = self.describe(node_oid, target_oid=target_oid)
        if type(fields) is not dict:
            raise ValueError("psm-call-binding-fields-required")
        assigned = {}
        for p in call.parameters:
            if p.direction == 2 or p.kind == "MNonexistentDataElementDescription":
                continue
            if p.kind == "MDefaultValueDescription":
                value = True
            else:
                if p.field not in fields:
                    raise ValueError("psm-call-binding-input-missing:" + p.field)
                value = fields[p.field]
            _validate_value(p.datatype, value)
            assigned[p.name] = value
        return assigned

    def outputs(self, node_oid, values, *, target_oid):
        call = self.describe(node_oid, target_oid=target_oid)
        if type(values) is not dict:
            raise ValueError("psm-call-binding-current-outputs-required")
        declared = {p.name for p in call.parameters if p.direction in (2, 3)}
        bound = [p for p in call.parameters if p.direction in (2, 3) and p.kind == "MDataElementDescription"]
        if set(values) - declared or any(p.name not in values for p in bound):
            raise ValueError("psm-call-binding-exact-bound-outputs-required")
        updates = {}
        for p in bound:
            value = values[p.name]
            _validate_value(p.datatype, value)
            updates[p.field] = value
        return updates
