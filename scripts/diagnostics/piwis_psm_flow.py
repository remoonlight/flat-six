"""Read the retained PSM CTS control model as data, without loading Java code.

Only the fingerprinted PSM object and its node runtime are accepted. Literal
metadata construction is interpreted; actions, conditions and ECU calls are not
executed. Node links do not establish safe cancellation or vehicle applicability.
The source-condition evaluator below reads explicit state only. It neither
advances the runtime nor invokes actions or the termination context.
"""
from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path

from .piwis_compilation import inspect_compilation


FLOW_SHA256 = "64d5375ee5d21e20a0ae5191a44b1b45a15b3c61bb0e5abbe7c95997efbadaf3"
NODE_RUNTIME_SHA256 = "db6dccb350bffb37c7b9204b5403387d257203b00613882a224862bfad4ce08f"
MAIN_CLASS = "ctspackage.CTc_X8R40DFJ413M5C81D8BB"
NODE_PACKAGE = "de/dsa/rcp/plugins/ts/rtengine/nodes/"
_STR = "Ljava/lang/String;"
# Argument order follows this runtime's constructor field assignments, not labels.
_BASE = (("nodeType", "I"), ("name", _STR), ("oid", _STR), ("oidNext", _STR),
         ("isIgnored", "Z"), ("decisionType", "I"), ("conditionMode", "I"),
         ("shouldStartAsynchronously", "Z"), ("methodName", _STR), ("structuralRootOID", _STR),
         ("isHidden", "Z"), ("ignoreCodeMutex", "Z"), ("isArtificial", "Z"), ("parentNodeOID", _STR))
_CONSTRUCTORS = {
    "MNodeDescription": _BASE,
    "MNodeDescriptionDecisionCondition": _BASE + (("tryCatchBlockType", "I"),),
    "MNodeDescriptionJump": _BASE + (("mRecursiveResetDecisionsIfNeeded", "Z"),),
    "MNodeDescriptionScreen": _BASE + (("mScreenHandleVarName", _STR),),
    "MNodeDescriptionErase": _BASE + (("mEraseTargetId", _STR),),
}
_END_FIELDS = (("endNodeOID", _STR), ("parmName", _STR), ("stringResourceOID", _STR))
_ARRAYS = {"java/lang/String", "[Ljava/lang/String;", NODE_PACKAGE + "MNodeDescription",
           NODE_PACKAGE + "IEndNodeDescription"}
_UNSET = object()

# Predicates from this exact CTS, keyed by condition-node identity. Keep query
# failure separate from result status: initial-query failure takes another path.
_CONDITION_RULES = {
    "UKN_X6T40DFJ411B5C81D8BB": ("boolean", "routineRunning", False),
    "UKN_X6T40DFJ41BC5C81D8BB": ("boolean", "finishFlag", True),
    "UKN_X6T40DFJ41FC5C81D8BB": ("boolean", "finishFlag", False),
    "UKN_X6T40DFJ41UA5C81D8BB": ("boolean", "routineRunning", True),
    "UKN_X6U40DFJ411H5C81D8BB": ("termination",),
    "UKN_X6U40DFJ41NJ5C81D8BB": ("boolean", "hasError", False),
    "UKN_X6U40DFJ41TG5C81D8BB": ("boolean", "hasError", True),
    "UKN_X7S40DFJ41135C81D8BB": ("boolean", "hasError", False),
    "UKN_X7S40DFJ41D15C81D8BB": ("boolean", "hasError", False),
    "UKN_X7S40DFJ41P25C81D8BB": ("boolean", "hasError", True),
    "UKN_X7S40DFJ41UT5C81D8BB": ("query-error", False),
    "UKN_X8R40DFJ41KN5C81D8BB": ("boolean", "bLineWithComboBox", True),
    "UKN_XNS40DFJ41395C81D8BB": ("boolean", "hasError", True),
    "UKN_XNS40DFJ41855C81D8BB": ("boolean", "hasError", True),
    "UKN_XNS40DFJ41945C81D8BB": ("boolean", "hasError", False),
    "UKN_XNS40DFJ41K85C81D8BB": ("boolean", "hasError", False),
    "UKN_XNS40DFJ41Q35C81D8BB": ("boolean", "hasError", True),
    "UKN_XNS40DFJ41R75C81D8BB": ("boolean", "hasError", False),
    "UKN_XNS40DFJ41R95C81D8BB": ("boolean", "hasError", True),
    "UKN_XOR40DFJ412S5C81D8BB": ("step", 4, True),
    "UKN_XOR40DFJ41ER5C81D8BB": ("step", 2, True),
    "UKN_XOR40DFJ41FQ5C81D8BB": ("step", 3, True),
    "UKN_XOR40DFJ41LS5C81D8BB": ("query-error", True),
    "UKN_XOR40DFJ41NN5C81D8BB": ("boolean", "bLineWithComboBox", False),
    "UKN_XOR40DFJ41PS5C81D8BB": ("boolean", "hasError", False),
    "UKN_XOR40DFJ41VQ5C81D8BB": ("step", 1, True),
    "UKN_XOR40DFJ41VR5C81D8BB": ("step", 4, False),
}
_STATE_BOOLEANS = frozenset(("routineRunning", "finishFlag", "terminate", "hasError",
                             "firstReqRoutine", "bLineWithComboBox"))
_STATE_ACTION_NODES = frozenset((
    "UKN_X6T40DFJ413B5C81D8BB", "UKN_X6T40DFJ41LA5C81D8BB",
    "UKN_X7S40DFJ4185C81D8BB", "UKN_X8R40DFJ41FN5C81D8BB",
    "UKN_XLU40DFJ412Q5C81D8BB", "UKN_XLU40DFJ41LO5C81D8BB",
    "UKN_XNS40DFJ41665C81D8BB", "UKN_XNS40DFJ41A55C81D8BB",
    "UKN_XNS40DFJ41B45C81D8BB", "UKN_XNS40DFJ41Q55C81D8BB",
    "UKN_XNS40DFJ41S35C81D8BB", "UKN_XOR40DFJ419Q5C81D8BB",
    "UKN_XOR40DFJ41AS5C81D8BB", "UKN_XOR40DFJ41GR5C81D8BB",
    "UKN_XOR40DFJ41HQ5C81D8BB", "UKN_XOR40DFJ41NP5C81D8BB",
))
_STATE_TRIGGER_NODES = frozenset((
    "UKN_X6T40DFJ41GA5C81D8BB", "UKN_X7S40DFJ41D5C81D8BB",
    "UKN_XLU40DFJ41QO5C81D8BB", "UKN_XNS40DFJ41V55C81D8BB",
    "UKN_XOR40DFJ41SP5C81D8BB",
))
_SETUP_NODES = (
    "UKN_X6U40DFJ41DJ5C81D8BB", "UKN_X6U40DFJ41IJ5C81D8BB", "UKN_X6U40DFJ41JH5C81D8BB",
)
_SERVICE_FIELDS = (
    ("RollenmodusStartRoutine", "serviceRollenModusStart"),
    ("RollenmodusRequestRoutineResults", "serviceRollenModusRequest"),
    ("RollenmodusStopRoutine", "serviceRollenModusStop"),
)
_CONFIG_FIELDS = (
    ("RoutineStarted.value[0]", "routineStarted"),
    ("RoutineRunning.value[0]", "routineRuns"),
    ("RoutineStoppedSuccessful_1.value[0]", "routineStoppedSuccessful_1"),
    ("RoutineStoppedSuccessful_2.value[0]", "routineStoppedSuccessful_2"),
    ("ReqParam_1.value[0]", "requestParam1"),
    ("ReqParam_2.value[0]", "requestParam2"),
)


def _arguments(fields, values):
    if len(fields) != len(values):
        raise ValueError("psm-model-constructor-arity")
    result = {}
    for (name, kind), value in zip(fields, values):
        if kind == _STR:
            if value is not None and type(value) is not str:
                raise ValueError("psm-model-string-argument")
        elif type(value) is not int or kind == "Z" and value not in (0, 1):
            raise ValueError("psm-model-integer-argument")
        result[name] = bool(value) if kind == "Z" else value
    return result


def _literal_array(method):
    """Interpret the supported constant-array grammar, rejecting other bytecode."""
    if method.get("access", 0) & 8 == 0 or method.get("exceptionHandlers"):
        raise ValueError("psm-model-static-literals-required")
    stack, default_null_slots = [], []

    def pop():
        if not stack:
            raise ValueError("psm-model-stack-underflow")
        return stack.pop()

    def freeze(value, active=(), path=()):
        if isinstance(value, dict):
            if id(value) in active:
                raise ValueError("psm-model-cyclic-array")
            if "array" in value:
                # JVM reference arrays start with null. Scope/end tables are
                # deliberately sparse and indexed against the complete node list.
                result = []
                for index, item in enumerate(value["array"]):
                    if item is _UNSET:
                        default_null_slots.append([*path, index]); result.append(None)
                    else:
                        result.append(freeze(item, (*active, id(value)), (*path, index)))
                return result
            if value.get("fields") is None:
                raise ValueError("psm-model-object-uninitialized")
            return {"nodeClass": value["class"], "constructorPc": value["constructorPc"], **value["fields"]}
        return value

    code = method.get("instructions", [])
    for n, ins in enumerate(code):
        op = ins["opcode"]
        if op == 1:
            stack.append(None)
        elif 2 <= op <= 8:
            stack.append(op - 3)
        elif op in (16, 17):
            stack.append(ins["number"])
        elif op in (18, 19) and ("string" in ins or type(ins.get("number")) is int):
            stack.append(ins.get("string", ins.get("number")))
        elif op == 89:
            value = pop(); stack.extend((value, value))
        elif op == 189:
            count = pop(); kind = ins.get("classReference")
            if type(count) is not int or not 0 <= count <= 4096 or kind not in _ARRAYS:
                raise ValueError("psm-model-array-type-or-size")
            stack.append({"array": [_UNSET] * count, "kind": kind})
        elif op == 187 and ins.get("classReference") in {NODE_PACKAGE + k for k in _CONSTRUCTORS}:
            stack.append({"class": ins["classReference"], "fields": None})
        elif op == 183:
            call = ins.get("call", {}); owner = call.get("owner", "")
            fields = _CONSTRUCTORS.get(owner.removeprefix(NODE_PACKAGE)) if owner.startswith(NODE_PACKAGE) else None
            if (fields is None or call.get("name") != "<init>"
                    or call.get("descriptor") != "(" + "".join(k for _, k in fields) + ")V"):
                raise ValueError("psm-model-constructor-unsupported")
            values = [pop() for _ in fields][::-1]; receiver = pop()
            if (type(receiver) is not dict or receiver.get("class") != owner
                    or receiver.get("fields", _UNSET) is not None):
                raise ValueError("psm-model-constructor-receiver")
            receiver.update(fields=_arguments(fields, values), constructorPc=ins["pc"])
        elif op == 184:
            call = ins.get("call", {})
            if call != {"owner": NODE_PACKAGE + "EndNodeDescriptionRe", "name": "from",
                        "descriptor": "(" + _STR * 3 + ")L" + NODE_PACKAGE + "EndNodeDescriptionRe;"}:
                raise ValueError("psm-model-factory-unsupported")
            values = [pop() for _ in _END_FIELDS][::-1]
            stack.append({"class": call["owner"], "fields": _arguments(_END_FIELDS, values), "constructorPc": ins["pc"]})
        elif op == 83:
            value, index, array = pop(), pop(), pop()
            if (type(array) is not dict or "array" not in array or type(index) is not int
                    or not 0 <= index < len(array["array"]) or array["array"][index] is not _UNSET):
                raise ValueError("psm-model-array-store")
            kind = array["kind"]
            valid = (kind == "java/lang/String" and type(value) is str
                     or kind == "[Ljava/lang/String;" and type(value) is dict and value.get("kind") == "java/lang/String"
                     or kind == NODE_PACKAGE + "MNodeDescription" and type(value) is dict and value.get("class") in {NODE_PACKAGE + k for k in _CONSTRUCTORS}
                     or kind == NODE_PACKAGE + "IEndNodeDescription" and type(value) is dict and value.get("class") == NODE_PACKAGE + "EndNodeDescriptionRe")
            if not valid:
                raise ValueError("psm-model-array-value-type")
            array["array"][index] = value
        elif op == 176 and n == len(code) - 1 and len(stack) == 1:
            value = pop()
            if type(value) is not dict or "array" not in value:
                raise ValueError("psm-model-array-return-required")
            kind = value["kind"]
            descriptor = "()[" + (kind if kind.startswith("[") else "L" + kind + ";")
            if method.get("descriptor") != descriptor:
                raise ValueError("psm-model-array-return-type")
            return {"values": freeze(value), "defaultNullSlots": default_null_slots}
        else:
            raise ValueError("psm-model-bytecode-unsupported")
        if len(stack) > 4096:
            raise ValueError("psm-model-stack-limit")
    raise ValueError("psm-model-array-return-required")


def inspect_psm_flow(raw, node_runtime):
    if (type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != FLOW_SHA256
            or type(node_runtime) is not bytes or hashlib.sha256(node_runtime).hexdigest() != NODE_RUNTIME_SHA256):
        raise ValueError("psm-model-source-fingerprint")
    data = inspect_compilation(raw)
    if data["fullyQualifiedClassName"] != MAIN_CLASS or len(data["classes"]) != 1:
        raise ValueError("psm-model-main-class")
    cls = data["classes"][0]; methods = {m["name"]: m for m in cls["class"]["methods"]}
    suffix = MAIN_CLASS.rsplit(".", 1)[1] + "_0"
    prefixes = {"nodes": "nodeDescriptions", "decisionNodeSequences": "decisionsAndConditions",
                "conditionScopes": "conditionScopes", "endNodes": "endNodeDescriptions",
                "forkDescriptions": "forkDescriptions", "forkJoinScopes": "forkJoinScopes"}
    model, locations = {}, {}
    for key, prefix in prefixes.items():
        name = prefix + suffix; method = methods[name]
        literals = _literal_array(method); model[key] = literals["values"]
        locations[key] = {"method": name, "objectCodeOffset": cls["classOffsetInObject"] + method["codeOffset"],
                          "methodCodeSha256": method["codeSha256"], "defaultNullSlots": literals["defaultNullSlots"]}
    nodes = model["nodes"]; by_oid = {node["oid"]: node for node in nodes}
    if len(nodes) != len(by_oid) or any(type(oid) is not str or not oid.startswith("UKN_") for oid in by_oid):
        raise ValueError("psm-model-node-identity")
    if len(model["conditionScopes"]) != len(nodes) or len(model["endNodes"]) != len(nodes):
        raise ValueError("psm-model-node-table-length")
    # This exact guide has asynchronous calls, but no FORK/JOIN nodes. Keep the
    # retained empty/default-null tables explicit instead of inferring concurrency
    # from node numbers (10 is DisplayScreen, 11 is Erase; FORK/JOIN are 13/14).
    if (model["forkDescriptions"] or len(model["forkJoinScopes"]) != len(nodes)
            or any(scope is not None for scope in model["forkJoinScopes"])
            or any(node["nodeType"] in (13, 14) for node in nodes)):
        raise ValueError("psm-model-unqualified-fork-join")
    unresolved, method_references = [], []
    for node in nodes:
        for field in ("oidNext", "structuralRootOID", "parentNodeOID"):
            if node[field] is not None and node[field] not in by_oid:
                unresolved.append({"nodeOID": node["oid"], "field": field, "reference": node[field]})
        if node["methodName"] is not None:
            # Runtime-managed decision/end/external-call nodes can carry a
            # generated method name without a corresponding local Java body.
            # Keep that observation distinct from a missing graph edge.
            method_references.append({"nodeOID": node["oid"], "reference": node["methodName"],
                                      "localBodyPresent": node["methodName"] in methods,
                                      "dispatchVerified": False})
    for index, (scope, end) in enumerate(zip(model["conditionScopes"], model["endNodes"])):
        if scope is not None and scope not in by_oid:
            unresolved.append({"nodeOID": nodes[index]["oid"], "field": "conditionScopes", "reference": scope})
        if end is not None and end["endNodeOID"] != nodes[index]["oid"]:
            raise ValueError("psm-model-end-node-index")
    for sequence in model["decisionNodeSequences"]:
        for oid in sequence:
            if oid not in by_oid:
                unresolved.append({"field": "decisionNodeSequences", "reference": oid})
    return {"schemaVersion": 1, "kind": "piwis-psm-cts-literal-model", "entityOID": data["entityOID"],
            "sourceSha256": FLOW_SHA256, "nodeRuntimeSha256": NODE_RUNTIME_SHA256,
            "model": model, "locations": locations, "unresolvedNodeReferences": unresolved,
            "methodReferences": method_references,
            "targetExecuted": False, "noDeviceIO": True, "executionEnabled": False,
            "completeProcedureVerified": False, "safeStopAndResumeQualified": False,
            "limitations": ["literal descriptors only; action and condition bodies are not executed",
                            "runtime source selection, vehicle applicability, session and safe-stop rules remain unqualified"]}


class PsmRollerSourceConditions:
    """Evaluate all 27 source predicates in the 13 retained decisions, offline.

    Values must be supplied from a separately qualified source of current state.
    No absent Boolean is treated as false. must_terminate_cts represents the
    original context getter's value; a true predicate does not prove an ECU has
    stopped or that the diagnostic link can be released. Returning matching
    predicates preserves source order without claiming runtime scheduling.
    """

    def __init__(self, workflow: bytes, node_runtime: bytes):
        source = inspect_psm_flow(workflow, node_runtime)
        if source["unresolvedNodeReferences"]:
            raise ValueError("psm-condition-unresolved-source")
        nodes = {n["oid"]: n for n in source["model"]["nodes"]}
        conditions = {oid for oid, n in nodes.items() if n["nodeType"] == 3}
        if conditions != set(_CONDITION_RULES):
            raise ValueError("psm-condition-source-set")
        self._decisions = {}
        seen = []
        for sequence in source["model"]["decisionNodeSequences"]:
            root, *branches = sequence
            if root in self._decisions or nodes[root]["nodeType"] != 2 or not branches:
                raise ValueError("psm-condition-source-sequence")
            if any(oid not in conditions or nodes[oid]["oidNext"] is None for oid in branches):
                raise ValueError("psm-condition-source-sequence")
            seen.extend(branches)
            self._decisions[root] = tuple((oid, nodes[oid]["oidNext"]) for oid in branches)
        if len(seen) != len(conditions) or set(seen) != conditions:
            raise ValueError("psm-condition-source-coverage")

    @property
    def decision_ids(self):
        return tuple(self._decisions)

    @staticmethod
    def current_state(fields):
        """Project current guide fields onto this source predicate vocabulary."""
        if type(fields) is not dict or any(type(k) is not str for k in fields):
            raise ValueError("psm-condition-state-fields")
        return {k: v for k, v in fields.items() if k in _STATE_BOOLEANS | {"step"}}

    @staticmethod
    def _validate_state(fields, must_terminate_cts):
        if type(fields) is not dict or set(fields) - (_STATE_BOOLEANS | {"step"}):
            raise ValueError("psm-condition-state-fields")
        for key, value in fields.items():
            if key == "step":
                if type(value) is not int or not -(2 ** 31) <= value < 2 ** 31:
                    raise ValueError("psm-condition-step-type")
            elif type(value) is not bool:
                raise ValueError("psm-condition-boolean-type")
        if must_terminate_cts is not None and type(must_terminate_cts) is not bool:
            raise ValueError("psm-condition-context-type")

    def evaluate_condition(self, node_oid, fields, *, must_terminate_cts=None):
        if type(node_oid) is not str or node_oid not in _CONDITION_RULES:
            raise ValueError("psm-condition-node-unknown")
        self._validate_state(fields, must_terminate_cts)

        def read(key):
            if key not in fields:
                raise ValueError("psm-condition-state-missing:" + key)
            return fields[key]

        rule = _CONDITION_RULES[node_oid]
        if rule[0] == "boolean":
            return read(rule[1]) is rule[2]
        if rule[0] == "step":
            return (read("step") == rule[1]) is rule[2]
        if rule[0] == "query-error":
            return read("hasError") and read("firstReqRoutine") is rule[1]
        if read("terminate"):
            return True
        if must_terminate_cts is None:
            raise ValueError("psm-condition-context-missing")
        return must_terminate_cts

    def evaluate_decision(self, node_oid, fields, *, must_terminate_cts=None):
        if type(node_oid) is not str or node_oid not in self._decisions:
            raise ValueError("psm-condition-decision-unknown")
        return tuple({"nodeOID": oid, "nextOID": target,
                      "matches": self.evaluate_condition(oid, fields, must_terminate_cts=must_terminate_cts)}
                     for oid, target in self._decisions[node_oid])

    def select_next_condition(self, node_oid, fields, *, after_index=-1,
                              manager_terminated=False, must_terminate_cts=None):
        """Select one source branch in a single offline decision evaluation.

        The retained MutexCodeExecutor$3 starts after the last executed index
        and returns the first true condition, without evaluating later ones.
        None means no condition was selected (or the manager is terminated),
        not that the procedure or ECU is safely stopped. Waiting, rearming,
        decision scopes, mutexes and external actions are not executed here.
        """
        if type(node_oid) is not str or node_oid not in self._decisions:
            raise ValueError("psm-condition-decision-unknown")
        branches = self._decisions[node_oid]
        if type(after_index) is not int or not -1 <= after_index < len(branches):
            raise ValueError("psm-condition-index-invalid")
        if type(manager_terminated) is not bool:
            raise ValueError("psm-condition-manager-state-invalid")
        if manager_terminated:
            return None
        self._validate_state(fields, must_terminate_cts)
        for index in range(after_index + 1, len(branches)):
            oid, target = branches[index]
            if self.evaluate_condition(oid, fields, must_terminate_cts=must_terminate_cts):
                return {"nodeOID": oid, "nextOID": target, "index": index}
        return None


def _literal_state_changes(method, field_types):
    """Read only complete straight-line assignments; never skip a call/body.

    This is the grammar of the 16 pinned state-only nodes, not a Java VM. Other
    actions (including ones mixing state with UI calls) remain unsupported.
    """
    if method.get("exceptionHandlers") or method.get("access", 0) & 8 or not method.get("descriptor", "").endswith(")V"):
        raise ValueError("psm-state-method-shape")
    code = method.get("instructions", [])
    if not code or code[-1]["opcode"] != 177:
        raise ValueError("psm-state-method-return")

    def field(ins, opcode):
        ref = ins.get("field", {})
        if (ins["opcode"] != opcode or ref.get("owner") != MAIN_CLASS.replace(".", "/")
                or ref.get("name") not in field_types or ref.get("descriptor") != field_types[ref["name"]]):
            raise ValueError("psm-state-field-binding")
        return {"name": ref["name"], "descriptor": ref["descriptor"]}

    changes, index = [], 0
    while index < len(code) - 1:
        if code[index]["opcode"] != 42 or index + 2 >= len(code):
            raise ValueError("psm-state-assignment-shape")
        if code[index + 1]["opcode"] == 180:
            # this.arrErrStrPlaceHolder[1] = this.<service name>
            part = code[index:index + 6]
            if len(part) != 6 or [i["opcode"] for i in part] != [42, 180, 4, 42, 180, 83]:
                raise ValueError("psm-state-array-assignment")
            target, value = field(part[1], 180), field(part[4], 180)
            if target != {"name": "arrErrStrPlaceHolder", "descriptor": "[Ljava/lang/String;"} or value["descriptor"] != _STR:
                raise ValueError("psm-state-array-binding")
            changes.append({"kind": "array-element", "target": target, "index": 1, "source": value})
            index += 6
            continue
        ins = code[index + 1]
        if ins["opcode"] == 42:
            if index + 3 >= len(code):
                raise ValueError("psm-state-assignment-shape")
            value = {"kind": "field", **field(code[index + 2], 180)}
            target_index = index + 3
        elif ins["opcode"] in (1, 3, 4, 18, 19):
            value = {"kind": "literal", "value": None if ins["opcode"] == 1 else
                     ins["opcode"] - 3 if ins["opcode"] in (3, 4) else ins.get("string", _UNSET)}
            if value["value"] is _UNSET:
                raise ValueError("psm-state-literal-type")
            target_index = index + 2
        else:
            raise ValueError("psm-state-assignment-shape")
        target = field(code[target_index], 181)
        kind = target["descriptor"]
        if value["kind"] == "field":
            if value["descriptor"] != kind or kind not in (_STR, "Lde/dsa/pidt/datatypes/i18n/L10nText;"):
                raise ValueError("psm-state-assignment-type")
        elif kind == "Z" and type(value["value"]) is int and value["value"] in (0, 1):
            value["value"] = bool(value["value"])
        elif not (value["value"] is None and kind.startswith(("L", "["))
                  or kind == _STR and type(value["value"]) is str):
            raise ValueError("psm-state-assignment-type")
        changes.append({"kind": "field", "target": target, "source": value})
        index = target_index + 1
    if index != len(code) - 1 or not changes:
        raise ValueError("psm-state-method-shape")
    return tuple(changes)


def _replace_error_placeholder(state, value):
    """Update the source String[] slot in a copied state, preserving aliases."""
    if "arrErrStrPlaceHolder" not in state:
        raise ValueError("psm-state-field-missing:arrErrStrPlaceHolder")
    original = state["arrErrStrPlaceHolder"]
    if type(original) is not list or any(item is not None and type(item) is not str for item in original):
        raise ValueError("psm-state-field-type:arrErrStrPlaceHolder")
    if len(original) < 2:
        raise ValueError("psm-state-array-length")
    copied = list(original)
    for key in state:
        if state[key] is original:
            state[key] = copied
    copied[1] = value


class PsmRollerSourceActions:
    """Apply the pinned state-only source nodes to an explicit offline state.

    Input is not mutated. Reference-valued fields are copied as references;
    the one written String[] is copied together with its top-level aliases.
    Missing read values/arrays reject the entire update. No state method that
    calls a UI, context, logger or vehicle service is admitted here. These nodes
    do not establish initial state, job success, scheduling or safe release.
    Five state-only trigger predicates are bound separately from UI events.
    apply_setup separately models the three fixed map/error setup methods with
    a no-op logging boundary. It does not qualify the maps or open a session.
    """

    def __init__(self, workflow: bytes, node_runtime: bytes):
        model = inspect_psm_flow(workflow, node_runtime)
        if model["unresolvedNodeReferences"]:
            raise ValueError("psm-state-unresolved-source")
        cls = inspect_compilation(workflow)["classes"][0]["class"]
        methods = {m["name"]: m for m in cls["methods"]}
        fields = {f["name"]: f["descriptor"] for f in cls["fields"]}
        self._changes, self._triggers = {}, {}
        for node in model["model"]["nodes"]:
            if node["oid"] in _STATE_ACTION_NODES:
                method = methods.get(node["methodName"])
                if method is None or node["nodeType"] == 3:
                    raise ValueError("psm-state-source-node")
                self._changes[node["oid"]] = _literal_state_changes(method, fields)
            elif node["oid"] in _STATE_TRIGGER_NODES:
                method = methods.get(node["methodName"])
                code = method.get("instructions", []) if method else []
                ref = code[1].get("field", {}) if len(code) == 3 else {}
                if (node["nodeType"] != 8 or method is None or method.get("exceptionHandlers")
                        or method.get("access", 0) & 8 or not method.get("descriptor", "").endswith(")Z")
                        or [i["opcode"] for i in code] != [42, 180, 172]
                        or ref.get("owner") != MAIN_CLASS.replace(".", "/")
                        or ref.get("descriptor") != "Z" or fields.get(ref.get("name")) != "Z"):
                    raise ValueError("psm-state-trigger-source")
                self._triggers[node["oid"]] = ref["name"]
        if set(self._changes) != _STATE_ACTION_NODES:
            raise ValueError("psm-state-source-coverage")
        if set(self._triggers) != _STATE_TRIGGER_NODES:
            raise ValueError("psm-state-trigger-coverage")
        by_oid = {n["oid"]: n for n in model["model"]["nodes"]}
        if any(oid not in by_oid or by_oid[oid]["methodName"] not in methods for oid in _SETUP_NODES):
            raise ValueError("psm-setup-source-coverage")

    @property
    def action_ids(self):
        return tuple(self._changes)

    @property
    def trigger_ids(self):
        return tuple(self._triggers)

    @property
    def setup_ids(self):
        return _SETUP_NODES

    def evaluate_trigger(self, node_oid, fields):
        if type(node_oid) is not str or node_oid not in self._triggers:
            raise ValueError("psm-state-trigger-unsupported")
        key = self._triggers[node_oid]
        if type(fields) is not dict or key not in fields:
            raise ValueError("psm-state-trigger-missing")
        if type(fields[key]) is not bool:
            raise ValueError("psm-state-trigger-type")
        return fields[key]

    def apply_action(self, node_oid, fields):
        if type(node_oid) is not str or node_oid not in self._changes:
            raise ValueError("psm-state-action-unsupported")
        if type(fields) is not dict or any(type(key) is not str for key in fields):
            raise ValueError("psm-state-fields-type")
        state = dict(fields)

        def read(ref):
            name, kind = ref["name"], ref["descriptor"]
            if name not in state:
                raise ValueError("psm-state-field-missing:" + name)
            value = state[name]
            if (kind == _STR and value is not None and type(value) is not str
                    or kind == "[Ljava/lang/String;" and (type(value) is not list
                        or any(item is not None and type(item) is not str for item in value))):
                raise ValueError("psm-state-field-type:" + name)
            return value

        for change in self._changes[node_oid]:
            target, source = change["target"], change["source"]
            if change["kind"] == "array-element":
                value = read(source)
                _replace_error_placeholder(state, value)
            else:
                state[target["name"]] = source["value"] if source["kind"] == "literal" else read(source)
        return state

    def apply_setup(self, node_oid, fields):
        """Model source HashMap reads and setup-error precedence, without I/O.

        Maps must be plain dictionaries with exact String keys. Original service
        lookup catches Throwable, so null maps/bad value casts
        set serviceReadError and preserve partially assigned fields. Config
        checks all six keys before assigning; null String values are retained,
        while null maps/bad casts fail (not caught by that original method).
        Successful reads never clear prior error flags. Diagnostic readiness
        must be checked separately, even when startRequestRoutine becomes true.
        """
        if type(node_oid) is not str or node_oid not in _SETUP_NODES:
            raise ValueError("psm-setup-node-unsupported")
        if type(fields) is not dict or any(type(key) is not str for key in fields):
            raise ValueError("psm-state-fields-type")
        state = dict(fields)

        def read(key, kind):
            if key not in state:
                raise ValueError("psm-state-field-missing:" + key)
            value = state[key]
            if (kind == "boolean" and type(value) is not bool
                    or kind == "string" and value is not None and type(value) is not str):
                raise ValueError("psm-state-field-type:" + key)
            return value

        if node_oid == _SETUP_NODES[0]:
            mapping = read("mapService", "map")
            if mapping is not None and type(mapping) is not dict:
                raise ValueError("psm-setup-map-type")
            if mapping is None:
                state["serviceReadError"] = True
                return state
            if any(type(key) is not str for key in mapping):
                raise ValueError("psm-setup-map-key-type")
            for key, target in _SERVICE_FIELDS:
                value = mapping.get(key)
                if value is not None and type(value) is not str:
                    state["serviceReadError"] = True
                    break
                state[target] = value
                if value is None or value == "":
                    state["serviceReadError"] = True
            return state
        if node_oid == _SETUP_NODES[1]:
            mapping = read("mapConfig", "map")
            if type(mapping) is not dict:
                raise ValueError("psm-setup-config-map-type")
            if any(type(key) is not str for key in mapping):
                raise ValueError("psm-setup-map-key-type")
            if any(key not in mapping for key, _ in _CONFIG_FIELDS):
                state["configError"] = True
                return state
            for key, target in _CONFIG_FIELDS:
                value = mapping[key]
                if value is not None and type(value) is not str:
                    raise ValueError("psm-setup-config-value-type")
                state[target] = value
            return state
        # m_UKN_X6U40DFJ41JH5C81D8BB reads only the first matching branch.
        for flag, message, source in (
                ("serviceReadError", "diffFileError", "strDiffResultFileName"),
                ("configError", "configElementNotFound", "strCtsConfigMap"),
                ("hasError", "configurationError", "errorMapFileName")):
            if read(flag, "boolean"):
                state["errorMessage"] = message
                _replace_error_placeholder(state, read(source, "string"))
                state["bActivateErrorHandler"] = True
                return state
        state["startRequestRoutine"] = True
        return state


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--object", type=Path, required=True)
    parser.add_argument("--node-runtime", type=Path, required=True)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if args.object.stat().st_size > 4 * 1024 * 1024 or args.node_runtime.stat().st_size > 4 * 1024 * 1024:
        raise ValueError("psm-model-source-size")
    result = inspect_psm_flow(args.object.read_bytes(), args.node_runtime.read_bytes())
    with args.output.open("x", encoding="utf8") as stream:
        json.dump(result, stream, indent=2, ensure_ascii=True); stream.write("\n")
    print(json.dumps({"nodes": len(result["model"]["nodes"]),
                      "unresolvedNodeReferences": len(result["unresolvedNodeReferences"]), "executionEnabled": False}))


if __name__ == "__main__":
    main()
