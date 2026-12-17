"""The retained 27-node PSM initialization wrapper as a synchronous stepper.

Embedded operations are explicit, owned call snapshots. No callback, file,
vendor engine, MCD, device or vehicle operation is invoked automatically.
Snapshot copies do not emulate Java aliases outside this wrapper. Complete
source initialization is not vehicle/session or routine execution eligibility.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
import math

from .piwis_compilation import inspect_compilation
from .piwis_psm_flow import _literal_array, inspect_psm_flow
from .piwis_psm_session import PsmRollerSourceSession, PsmSourceEcu, PsmSourceEntrySnapshot

_SHA = "e7d23b57d078f449354061245ec56799582caa6ec9901e2f3127454722bae5df"
_CLASS = "Scc_XO59R0P341C3FFBF381"
_ROOT = "UKN_X769R0P341N9FFBF381"
_CONFIG = "UKN_X769R0P341B7FFBF381"
_ENTRY = "UKN_X769R0P341H8FFBF381"
_SERVICES = "UKN_XO59R0P341P5FFBF381"
_DATA = "UKN_XO59R0P34114FFBF381"
_BOOLS = frozenset(("hasError", "enableEnterDiagnosticMode", "updateSubDescriptionOnError", "updateButtonsOnError", "isEcuPresent"))
_MAPS = frozenset(("ctsConfigMap", "serviceMap", "serviceDataMap"))
_FORMALS = frozenset(("ctsName", "ctsOid", "hasError", "l10nErrorMessage", "ecuData", "ecuL10nName",
                      "ctsConfigFilename", "ctsConfigMap", "serviceMap", "enableEnterDiagnosticMode",
                      "updateSubDescriptionOnError", "updateButtonsOnError", "serviceDataMap"))
_FLAGS = (("updateSubDescriptionOnError", "updateSubDescriptionOnError"), ("updateButtonsOnError", "updateButtonsOnError"))
# (target, inputs, literal inputs, outputs). None discards an unbound output.
_CALLS = {
    _CONFIG: ("Scc_XQ7OV02341HFFFBF381", (("fileName", "configFilename"), *_FLAGS), (),
              (("ctsConfigMap", "ctsConfigMap"), ("hasError", "hasError"), ("l10nErrorMessage", None))),
    _ENTRY: ("Scc_XS3AUUL141T8FFBF381", (("ecuData", "ecuData"), *_FLAGS), (("useContextLocation", True),),
             (("ecuData", "ecuData"), ("isEcuPresent", "isEcuPresent"), ("l10nEcuName", "ecuL10nName"))),
    _SERVICES: ("Scc_X6H3NU1341E7FFBF381", (("fileName", "diffResultFilename"), ("ctsOid", "ctsOid"),
                ("ecuData", "ecuData"), ("serviceMap", "serviceMap"), *_FLAGS), (),
                (("serviceMap", "serviceMap"), ("l10nErrorMessage", "l10nErrorMessage"), ("hasError", "hasError"))),
    _DATA: ("Scc_XBOUK4C341G419I0G7H", (("fileName", "ctsConfigFilename"), *_FLAGS), (),
            (("serviceDataMap", "serviceDataMap"), ("hasError", "hasError"), ("l10nErrorMessage", "l10nErrorMessage"))),
}
_PREDICATES = {
    "UKN_X769R0P34117FFBF381": "hasError", "UKN_X769R0P34178FFBF381": "isEcuPresent",
    "UKN_X769R0P341B9FFBF381": "enableEnterDiagnosticMode", "UKN_XO59R0P341F5FFBF381": "hasError",
    "UKN_XO59R0P341N3FFBF381": "hasError",
}
_METHOD_HASHES = {
    'UKN_X769R0P341B7FFBF381': '7db3aa8139d597c60a89411b28b354999503fbfc7f5ee71dbd5034fb187d7a42',
    'UKN_X769R0P341B7FFBF381_0': 'f350393fe08f8dd70fd3e7219f706b7a0de00aaecf0e36118cd0d70a299ca41c',
    'UKN_X769R0P341H8FFBF381': 'ec0833405b401908c9981b801337a071019c37a4ad5d220e4bc728f63ae7b0ee',
    'UKN_X769R0P341H8FFBF381_0': 'c657455a39196720f6ca5c9db79dba2fc2a3a67e142e0d84742f5a26efd77c86',
    'UKN_XO59R0P34114FFBF381': '638752956b89957b67d7417496030f8c5c4541fcc23224ae4407ae32f974421c',
    'UKN_XO59R0P34114FFBF381_0': '9be0cafe3a0eb7a9cb2eb69005803e756df1934b0de031b296b70a376b1ca2bb',
    'UKN_XO59R0P341P5FFBF381': 'ad48b9ad32605e8ce6ba26905b13cb51952122331576c074929819dfd4647a9a',
    'UKN_XO59R0P341P5FFBF381_0': '8681b75c05aaf6e4424d9fa840175366d6ccd1346296736e5eaebc286dcbfce0',
    'initDataElements_0': '6cedd8a6ceebad4cf820e7885cdb3d02de89c8a49eb010f2b1644c466426f22d',
    'm_UKN_X1B0AP3641CVFFBF381': 'd8978a82e9854978d2f9dbbd5a2067b349e5139138e78b45041f6854b5ecfa7f',
    'm_UKN_X769R0P34117FFBF381': '0be8bd25e2886799b8e3a61d2cc767d6f8f9723aa78acf5722c682393961bfbe',
    'm_UKN_X769R0P34137FFBF381': '2b06fde6a842463e3d9ea50f59a90e7b7da87d19b7e97ea49e8cccb1e91edc55',
    'm_UKN_X769R0P34158FFBF381': 'd757af9e2686529826f84f7c17c72beab96b3ebd4dbc1015ce99bd1c0fbb2126',
    'm_UKN_X769R0P34178FFBF381': 'ace1f0ecc955d834a26135cc09c4043814c1184c85a92769033d6d2cd410573a',
    'm_UKN_X769R0P341B9FFBF381': '752dcc0e71488d2967508873fe03aaa7128e05a8dee45b9c35cd72edebcbbdf6',
    'm_UKN_X769R0P341L9FFBF381': '5e7b0368b6dda7448cafff143b31f637b13f560fb0d2fbc615f253e51c17ade6',
    'm_UKN_X769R0P341V6FFBF381': '6df8b4164c3f93c072576a3d2f40415b454c3ee6f4f9ace389f09e092a6d1ecc',
    'm_UKN_X9EBDP3641IVFFBF381': 'f5c080fc17b32829ffe7fb06c28fcf804f438a1812b95a12e24be07ba2dbbcb7',
    'm_UKN_XO59R0P341D5FFBF381': '1dc77d12a5283da948c3af6ac5618ee0a5d1367d143ff5b6df175ff3410b2f5f',
    'm_UKN_XO59R0P341F5FFBF381': '0be8bd25e2886799b8e3a61d2cc767d6f8f9723aa78acf5722c682393961bfbe',
    'm_UKN_XO59R0P341H3FFBF381': '879c62224c15893b7b2cbe11a4973f5df827f42a61c1d8cbccab0fac1c0333ce',
    'm_UKN_XO59R0P341H5FFBF381': '1438be9c6adabe13cdc4eae84931a409eaa28078f8be8062306686c0b341bdb4',
    'm_UKN_XO59R0P341N3FFBF381': '0be8bd25e2886799b8e3a61d2cc767d6f8f9723aa78acf5722c682393961bfbe',
    'm_UKN_XO59R0P341P3FFBF381': '800584ad7617e72ff3e6ab1fc6e734b08c0518864770538745acb1b82a6558a4',
    'm_UKN_XPKOPEQ441S7FFBF381': 'caeb28287bc810f78e4649c8aa7d7e2c43e63fbb52874462b2ac01d53566edab',
    'nodeDescriptionsScc_XO59R0P341C3FFBF381_0': 'c58c7a03a06e422543fa7a23b6480d1beb9fa45138f129e0d53fa3825533bd80',
    'scriptDecisionsScc_XO59R0P341C3FFBF381': '3f04dcc45401266a19dcda721f5f5ade30b6ae0e8b8ef7cfb18164398abe8991',
    'scriptDecisionsScc_XO59R0P341C3FFBF381_0': 'd43e00d2a368a4e01fb6db894c8285b64c78dc0eda69990713eea6acf5d1bfc9',
}


@dataclass(frozen=True)
class PsmInitMapSnapshot:
    entries: tuple


def _freeze(value, active=(), depth=0):
    if depth > 16:
        raise ValueError("psm-init-snapshot-depth")
    if value is None or type(value) in (str, bool, int, PsmSourceEcu):
        return value
    if type(value) is float and math.isfinite(value):
        return value
    if type(value) not in (dict, list, tuple) or id(value) in active or len(value) > 4096:
        raise ValueError("psm-init-snapshot-type-or-cycle")
    active = (*active, id(value))
    if type(value) is dict:
        if any(type(key) is not str for key in value):
            raise ValueError("psm-init-snapshot-map-key")
        return PsmInitMapSnapshot(tuple((key, _freeze(value[key], active, depth + 1)) for key in sorted(value)))
    return tuple(_freeze(v, active, depth + 1) for v in value)


def _thaw(value):
    if type(value) is PsmInitMapSnapshot:
        return {k: _thaw(v) for k, v in value.entries}
    if type(value) is tuple:
        return [_thaw(v) for v in value]
    return value


def _validate_field(name, value):
    if (name in _BOOLS and type(value) is not bool
            or name in _MAPS and value is not None and type(value) is not dict
            or name == "ecuData" and value is not None and type(value) is not PsmSourceEcu
            or name not in _BOOLS | _MAPS | {"ecuData", "context"} and value is not None and type(value) is not str):
        raise ValueError("psm-init-field-type:" + name)
    if name != "context":
        _freeze(value)


@dataclass(frozen=True, eq=False)
class PsmInitCall:
    node_oid: str
    target_oid: str
    arguments: tuple
    output_names: tuple[str, ...]

    def argument_snapshot(self):
        return {k: _thaw(v) for k, v in self.arguments}


@dataclass(frozen=True)
class PsmSourceInitializationSnapshot:
    config: PsmInitMapSnapshot
    services: PsmInitMapSnapshot
    service_data: PsmInitMapSnapshot
    entry: PsmSourceEntrySnapshot | None
    trace: tuple[str, ...]


class PsmRollerSourceInitialization:
    def __init__(self, workflow: bytes, node_runtime: bytes, *, wrapper_script: bytes):
        inspect_psm_flow(workflow, node_runtime)
        if type(wrapper_script) is not bytes or hashlib.sha256(wrapper_script).hexdigest() != _SHA:
            raise ValueError("psm-init-source-fingerprint")
        parsed = inspect_compilation(wrapper_script, "Script")
        if parsed["fullyQualifiedClassName"] != "ctspackage." + _CLASS:
            raise ValueError("psm-init-source-identity")
        methods = {m["name"]: m for m in parsed["classes"][0]["class"]["methods"]}
        if any(methods.get(name, {}).get("codeSha256") != digest for name, digest in _METHOD_HASHES.items()):
            raise ValueError("psm-init-source-method")
        calls = methods.get("embeddedCallDescriptions" + _CLASS + "_0", {}).get("instructions", ())
        target_literals = [ins["string"] for ins in calls if "string" in ins]
        if (len(target_literals) != 8 or dict(zip(target_literals[::2], target_literals[1::2]))
                != {oid: spec[0] for oid, spec in _CALLS.items()}):
            raise ValueError("psm-init-source-embedded-targets")
        nodes = _literal_array(methods["nodeDescriptions" + _CLASS + "_0"])["values"]
        self.nodes = {n["oid"]: n for n in nodes}
        if len(nodes) != 27 or len(self.nodes) != 27 or any(n["shouldStartAsynchronously"] or n["isIgnored"] for n in nodes):
            raise ValueError("psm-init-source-node-shape")
        # This pinned table contains only five literal constructor triples.
        triples, literals = {}, []
        for ins in methods["scriptDecisions" + _CLASS + "_0"]["instructions"]:
            if "string" in ins:
                literals.append(ins["string"])
            if ins.get("call", {}).get("name") == "<init>":
                if len(literals) != 3:
                    raise ValueError("psm-init-source-branch-literals")
                root, yes, no = literals; triples[root] = (yes, no); literals = []
        if literals or set(triples) != set(_PREDICATES) or {n["oid"] for n in nodes if n["nodeType"] == 4} != set(_CALLS):
            raise ValueError("psm-init-source-branch-or-call-set")
        for node in nodes:
            refs = (node["oidNext"], *triples.get(node["oid"], ()))
            if any(ref is not None and ref not in self.nodes for ref in refs):
                raise ValueError("psm-init-source-edge-missing")
        self.branches = triples

    def start(self, formal_fields: dict, *, context):
        if type(formal_fields) is not dict or set(formal_fields) != _FORMALS:
            raise ValueError("psm-init-formal-fields-incomplete")
        for name, value in formal_fields.items():
            _validate_field(name, value)
        state = {k: _thaw(_freeze(v)) for k, v in formal_fields.items()}
        state.update(isEcuPresent=False, scriptName="DEPRECATED_DSA_UTIL_Init_CTS_V2",
                     diffResultFilename="diff-result.xml", configFilename="", context=context)
        return PsmInitializationFrame(self, state)

    def from_psm_guide(self, fields: dict, *, context):
        """Map root inputs and create this callee's source-qualified defaults.

        Root OUT parameters are not copied inward by ParameterPasser. In/out
        ECU, configuration and service-map values are copied, and the three flags are literal
        True in this exact root call. Complete wrapper return mapping is below.
        """
        if type(fields) is not dict or fields.get("hasError") is not False:
            raise ValueError("psm-init-guide-state-unconfirmed")
        names = {"ctsName": "strCtsName", "ctsOid": "strCtsOid", "ecuData": "ecuData",
                 "ctsConfigFilename": "strCtsConfigMap", "ctsConfigMap": "mapConfig", "serviceMap": "mapService"}
        if any(name not in fields for name in names.values()):
            raise ValueError("psm-init-guide-input-missing")
        return self.start({**{k: fields[v] for k, v in names.items()},
                           "hasError": False, "l10nErrorMessage": None, "ecuL10nName": None, "serviceDataMap": {},
                           "enableEnterDiagnosticMode": True, "updateSubDescriptionOnError": True,
                           "updateButtonsOnError": True}, context=context)

    def apply_action(self, node_oid, fields):
        """Own actions only; return source fields and the modeled log text."""
        node = self.nodes.get(node_oid)
        if node is None or node["nodeType"] != 12 or type(fields) is not dict:
            raise ValueError("psm-init-action-unsupported")
        state = dict(fields)
        if node_oid == "UKN_X1B0AP3641CVFFBF381":
            for name in ("ctsConfigMap", "serviceMap"):
                _validate_field(name, state[name])
                if state[name] is None:
                    state[name] = {}
            return state, None
        if node_oid == "UKN_X9EBDP3641IVFFBF381":
            name, cts = state["ctsConfigFilename"], state["ctsName"]
            _validate_field("ctsConfigFilename", name); _validate_field("ctsName", cts)
            state["configFilename"] = name if name is not None and name != "" else ("null" if cts is None else cts) + ".xml"
            state["hasError"] = False
            return state, None
        messages = {
            "UKN_X769R0P34137FFBF381": ": Reading config file failed for cts ",
            "UKN_X769R0P34158FFBF381": ": Enter diagnostic mode succeeded, read config file for CTS",
            "UKN_X769R0P341L9FFBF381": ": Init CTS Sequence started for ",
            "UKN_X769R0P341V6FFBF381": ": Reading config file successful, check diff-results for cts ",
            "UKN_XO59R0P341D5FFBF381": ": Diff-Results successful.",
            "UKN_XO59R0P341H3FFBF381": ": Service Data Map successful. Init done for ",
            "UKN_XO59R0P341H5FFBF381": ": Checking diff-results failed for cts ",
            "UKN_XO59R0P341P3FFBF381": " : Reading Service Data Map failed for cts ",
            "UKN_XPKOPEQ441S7FFBF381": ": Enter diagnostic mode failed for CTS ",
        }
        _validate_field("scriptName", state["scriptName"]); _validate_field("ctsName", state["ctsName"])
        text = ("null" if state["scriptName"] is None else state["scriptName"]) + messages[node_oid] + ("null" if state["ctsName"] is None else state["ctsName"])
        if node_oid == "UKN_XPKOPEQ441S7FFBF381":
            state["hasError"] = True
        return state, text


class PsmInitializationFrame:
    def __init__(self, source, state):
        self._source, self._state = source, state
        self._next, self._pending, self._end = _ROOT, None, None
        self._trace, self._logs, self._completed = [], [], set()
        self._interrupted = None
        self._entry, self._entry_rejection = None, None
        self._error_stage = None

    @property
    def fields(self):
        return {k: v if k == "context" else _thaw(_freeze(v)) for k, v in self._state.items()}

    @property
    def trace(self):
        return tuple(self._trace)

    @property
    def logs(self):
        return tuple(self._logs)

    @property
    def end_node_oid(self):
        return self._end

    @property
    def error_stage(self):
        return self._error_stage

    def _arguments(self, oid):
        _, inputs, literals, _ = _CALLS[oid]
        return tuple((formal, _freeze(self._state[name])) for formal, name in inputs) + literals

    def advance(self):
        """Run own synchronous nodes until an explicit call or source end."""
        if self._interrupted is not None or self._end is not None:
            return None
        if self._pending is not None:
            return self._pending
        while self._next is not None:
            if len(self._trace) >= 128:
                raise ValueError("psm-init-source-step-limit")
            oid = self._next; node = self._source.nodes[oid]; self._trace.append(oid)
            kind = node["nodeType"]
            if kind == 1:
                self._end = oid
                return None
            if kind == 4:
                target, _, _, outputs = _CALLS[oid]
                self._pending = PsmInitCall(oid, target, self._arguments(oid), tuple(k for k, _ in outputs))
                return self._pending
            if kind == 12:
                self._state, log = self._source.apply_action(oid, self._state)
                if log is not None:
                    self._logs.append(log)
                if oid == "UKN_XPKOPEQ441S7FFBF381":
                    self._error_stage = "entry"
            elif kind == 16:
                flag = self._state[_PREDICATES[oid]]
                if type(flag) is not bool:
                    raise ValueError("psm-init-source-predicate-type")
                self._next = self._source.branches[oid][0 if flag else 1]
                continue
            elif kind not in (7, 9):
                raise ValueError("psm-init-source-node-unsupported")
            self._next = node["oidNext"]
        raise ValueError("psm-init-source-ended-without-end-node")

    def _current(self, call):
        if type(call) is not PsmInitCall or self._pending is not call or self._interrupted is not None:
            raise ValueError("psm-init-call-stale-or-foreign")
        if call.arguments != self._arguments(call.node_oid):
            raise ValueError("psm-init-call-inputs-changed")

    def _apply_outputs(self, call, outputs):
        self._current(call)
        if type(outputs) is not dict or set(outputs) != set(call.output_names):
            raise ValueError("psm-init-call-current-outputs-incomplete")
        bindings = _CALLS[call.node_oid][3]
        for formal, actual in bindings:
            _validate_field(actual or formal, outputs[formal])
        for formal, actual in bindings:
            if actual is not None:
                self._state[actual] = _thaw(_freeze(outputs[formal]))
        if outputs.get("hasError") is True:
            self._error_stage = {_CONFIG: "config", _SERVICES: "services", _DATA: "service-data"}[call.node_oid]
        self._completed.add(call.node_oid)
        self._next = self._source.nodes[call.node_oid]["oidNext"]
        self._pending = None

    def complete_call(self, call, outputs, *, execution_succeeded):
        self._current(call)
        if call.node_oid == _ENTRY:
            raise ValueError("psm-init-entry-source-observations-required")
        if execution_succeeded is not True:
            self.interrupt(call, "callback-result-unconfirmed")
            return
        self._apply_outputs(call, outputs)

    def complete_entry(self, call, *, session, observations, context_attributes, initial_ecu_name):
        self._current(call)
        if call.node_oid != _ENTRY or type(session) is not PsmRollerSourceSession:
            raise ValueError("psm-init-entry-call-or-source-required")
        prepared = session.prepare_psm_entry({"hasError": False, "ecuData": self._state["ecuData"]},
            context_attributes=context_attributes, initial_ecu_name=initial_ecu_name)
        result = session.apply_entry(prepared, observations=observations)
        try:
            self._entry = session.complete_source_entry(result)
        except ValueError as error:
            self._entry_rejection = str(error)
        self._apply_outputs(call, {"ecuData": result.fields["ecuData"], "isEcuPresent": result.fields["isEcuPresent"],
                                   "l10nEcuName": result.fields["l10nEcuName"]})
        return result

    def interrupt(self, call, reason):
        self._current(call)
        if type(reason) is not str or not reason:
            raise ValueError("psm-init-interruption-reason")
        self._interrupted = reason

    def complete_source_initialization(self):
        """Accept complete offline results only; never grant a vehicle lease."""
        if self._end is None or self._interrupted is not None or self._state["hasError"] is not False:
            raise ValueError("psm-init-source-incomplete-or-failed")
        required = {_CONFIG, _SERVICES, _DATA} | ({_ENTRY} if self._state["enableEnterDiagnosticMode"] else set())
        if self._completed != required or any(type(self._state[k]) is not dict for k in _MAPS):
            raise ValueError("psm-init-source-callback-results-incomplete")
        if self._state["enableEnterDiagnosticMode"] and (self._entry is None or self._entry_rejection is not None):
            raise ValueError("psm-init-source-entry-unconfirmed")
        return PsmSourceInitializationSnapshot(_freeze(self._state["ctsConfigMap"]), _freeze(self._state["serviceMap"]),
            _freeze(self._state["serviceDataMap"]), self._entry, self.trace)

    def return_to_psm_guide(self, fields):
        """Copy root OUT/in-out values even on a normal source error end.

        The root's serviceDataMap output is unbound. On interruption there is
        no completed source return. Source error text may be old: configuration
        reading explicitly discards its error-message output in this wrapper.
        """
        if self._end is None or self._interrupted is not None or type(fields) is not dict:
            raise ValueError("psm-init-source-return-unconfirmed")
        mapping = {"hasError": "hasError", "l10nErrorMessage": "l10nErrorMessage", "ecuData": "ecuData",
                   "l10nEcuName": "ecuL10nName", "mapConfig": "ctsConfigMap", "mapService": "serviceMap"}
        return {**fields, **{k: _thaw(_freeze(self._state[v])) for k, v in mapping.items()}}
