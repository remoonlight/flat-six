"""The configured global CTS_Start wrapper, with explicit missing child calls.

Only source-owned actions and parameter mappings execute here. Context getters,
logging and both child bodies are observation/model
boundaries. A completed wrapper is neither a qualified job nor vehicle startup.
The same-OID vehicle-specific wrapper is deliberately not accepted.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib

from .piwis_compilation import inspect_compilation
from .piwis_flow import description
from .piwis_psm_flow import _literal_array, inspect_psm_flow
from .piwis_psm_presentation import PsmSourcePresentationContext

_CLASS = "Scc_11930430706404614"
_SHA = "b58ea5ec35d806a63857d788813888774bfcf1895d80a6ee12a18455895b5218"
_ROOT = "UKN_11930430706404618"
_END = "UKN_11930430818904626"
_PARENT = "UKN_X6U40DFJ41SK5C81D8BB"
_GET = "UKN_X1GVGIT841I1FFBF381"
_EXECUTE = "UKN_XJ02HIT841N1FFBF381"
_INPUTS = (("ctsName", "strCtsName"), ("txtDescription", "descriptionInfoText"),
           ("txtSubdescription", "subdescriptionLoadText"))
_CALLS = {_GET: "Scc_XKESJIT841N3FFBF381", _EXECUTE: "Scc_XEHCLET8418VFFBF381"}
_METHODS = {
    "m_UKN_X6TTBJT841R9FFBF381": "da5e518971501bf0ad79fea1f1a94738a580a79583ae960844121ffe6062b927",
    "m_UKN_X7AO8JT841S8FFBF381": "9f91e43ed317fcb4795248a5376734b935752292d99579a66df9a0f81e733402",
    "m_UKN_XF1KTKT841JMFFBF381": "aa3fe7fb1f530041c7a388cb9fb415f8390eae3932ccbfe233c614d76764372f",
    "m_UKN_XJ80UKT841OMFFBF381": "a1ba4a9190cdbc1fda371c64ed0f901f1a930be3f3ee2eb40217e784ac35b9dc",
    "m_UKN_XNSM9JT84119FFBF381": "b01e05b407d56a58f15edd65fed242c22b5cbd66580546d03e4f3649d3b68d34",
}


@dataclass(frozen=True)
class PsmSourceCtsStartContext:
    # Explicit values of getCtsContext/getMCDLibrary and the two message-bar
    # getters. Null observations remain null; a library object is not a client.
    cts_context_present: bool
    mcd_library: object
    message_bars: tuple

    def __post_init__(self):
        if (type(self.cts_context_present) is not bool or type(self.message_bars) is not tuple
                or len(self.message_bars) != 2
                or any(v is not None and type(v) is not PsmSourcePresentationContext for v in self.message_bars)):
            raise ValueError("psm-start-context-observations")


@dataclass(frozen=True, eq=False)
class PsmSourceCtsStartCall:
    node_oid: str
    target_oid: str
    arguments: tuple
    output_names: tuple

    def argument_snapshot(self):
        # Preserve source List/Object aliases, never snapshot by deepcopy.
        return dict(self.arguments)


class PsmSourceCtsStartActionError(ValueError):
    def __init__(self, message, state):
        super().__init__(message)
        self.state = dict(state)


class PsmRollerSourceCtsStart:
    def __init__(self, workflow: bytes, node_runtime: bytes, *, start_script: bytes):
        inspect_psm_flow(workflow, node_runtime)
        if type(start_script) is not bytes or hashlib.sha256(start_script).hexdigest() != _SHA:
            raise ValueError("psm-start-configured-source-fingerprint")
        guide = inspect_compilation(workflow)
        parent = next(m for m in guide["classes"][0]["class"]["methods"] if m["name"] == _PARENT + "_0")
        if parent["codeSha256"] != "3fd182afe18082078a99c91b1884ea0de1a0a65830ee6efa5e6d9ef4c76817b8":
            raise ValueError("psm-start-parent-binding")
        parsed = inspect_compilation(start_script, "Script")
        if parsed["fullyQualifiedClassName"] != "ctspackage." + _CLASS:
            raise ValueError("psm-start-source-identity")
        methods = {m["name"]: m for m in parsed["classes"][0]["class"]["methods"]}
        if any(methods.get(k, {}).get("codeSha256") != v for k, v in _METHODS.items()):
            raise ValueError("psm-start-action-binding")
        nodes = _literal_array(methods["nodeDescriptions" + _CLASS + "_0"])
        self.nodes = {n["oid"]: n for n in nodes["values"]}
        deps = description(parsed)["dependencies"]
        if (len(self.nodes) != 9 or nodes["defaultNullSlots"]
                or {c["nodeOID"]: c["targetOID"] for c in deps} != _CALLS
                or any(not c["bindingVerified"] for c in deps)
                or any(n["shouldStartAsynchronously"] or n["isIgnored"] for n in self.nodes.values())):
            raise ValueError("psm-start-source-shape")

    def start(self, guide_fields, *, context):
        if (type(guide_fields) is not dict or any(name not in guide_fields for _, name in _INPUTS)
                or any(guide_fields[name] is not None and type(guide_fields[name]) is not str for _, name in _INPUTS)
                or context is not None and type(context) is not PsmSourceCtsStartContext):
            raise ValueError("psm-start-current-inputs")
        fields = {formal: guide_fields[name] for formal, name in _INPUTS}
        # Unbound OBJECT OUT is still initialized by the callee's source factory.
        fields.update(pidtMcdConvenience=object(), scriptName="DSA_UTIL_CTS_Start", taskList=[],
                      taskListAsObject=object(), contextStartName="DSA_UTIL_CTS_START_TASKS", context=context)
        return PsmSourceCtsStartFrame(self, fields)


class PsmSourceCtsStartFrame:
    def __init__(self, source, fields):
        self._source, self._state, self._current = source, fields, _ROOT
        self._pending = self._interrupted = None
        self._trace = []
        self._end = False

    @property
    def fields(self):
        return dict(self._state)

    @property
    def trace(self):
        return tuple(self._trace)

    @property
    def interrupted(self):
        return self._interrupted

    def _arguments(self, oid):
        if oid == _GET:
            return (("contextKey", self._state["contextStartName"]),)
        return (("taskList", self._state["taskList"]), ("ctsName", self._state["ctsName"]))

    def advance(self):
        if self._interrupted is not None or self._end:
            return None
        if self._pending is not None:
            return self._pending
        for _ in range(9):
            oid = self._current; node = self._source.nodes[oid]
            if oid in _CALLS:
                self._pending = PsmSourceCtsStartCall(oid, _CALLS[oid], self._arguments(oid),
                                                     ("contextValue",) if oid == _GET else ())
                return self._pending
            if node["nodeType"] == 12:
                try:
                    self._apply_action(oid)
                except Exception as error:
                    self._interrupted = "own-action-failed"
                    raise PsmSourceCtsStartActionError("psm-start-own-action:" + oid, self._state) from error
            elif node["nodeType"] == 1:
                if oid != _END:
                    raise ValueError("psm-start-unqualified-end")
                self._end = True
            elif node["nodeType"] != 9:
                raise ValueError("psm-start-unqualified-node")
            self._trace.append(oid); self._current = node["oidNext"]
            if self._end:
                return None
        raise ValueError("psm-start-step-budget")

    def _apply_action(self, oid):
        state = self._state
        if oid == "UKN_XF1KTKT841JMFFBF381":
            state["scriptName"] = "DSA_UTIL_CTS_Start"  # Original logging is a model boundary.
        elif oid == "UKN_XNSM9JT84119FFBF381":
            context = state["context"]
            if context is None or not context.cts_context_present:
                raise ValueError("psm-start-null-cts-context")
            state["pidtMcdConvenience"] = context.mcd_library
        elif oid == "UKN_X7AO8JT841S8FFBF381":
            value = state["taskListAsObject"]
            if value is not None and type(value) is not list:
                raise ValueError("psm-start-task-list-cast")
            state["taskList"] = value
        elif oid == "UKN_X6TTBJT841R9FFBF381":
            bars = state["context"].message_bars
            if bars[0] is None:
                raise ValueError("psm-start-null-first-message-bar")
            bars[0].description = state["txtDescription"]
            if bars[1] is None:
                raise ValueError("psm-start-null-second-message-bar")
            bars[1].sub_description = state["txtSubdescription"]
        elif oid != "UKN_XJ80UKT841OMFFBF381":
            raise ValueError("psm-start-own-action-unsupported")

    def complete_call(self, call, outputs, *, execution_succeeded):
        if self._interrupted is not None or self._pending is None or call is not self._pending:
            raise ValueError("psm-start-stale-or-foreign-call")
        if execution_succeeded is not True:
            self._interrupted = "child-failed-or-unknown"
            return
        if type(outputs) is not dict or set(outputs) != set(call.output_names):
            raise ValueError("psm-start-exact-current-outputs-required")
        if call.node_oid == _GET:
            self._state["taskListAsObject"] = outputs["contextValue"]
        self._trace.append(call.node_oid)
        self._current = self._source.nodes[call.node_oid]["oidNext"]
        self._pending = None

    def return_to_psm_guide(self):
        if not self._end or self._interrupted is not None:
            raise ValueError("psm-start-source-not-complete")
        # The actual parent metadata binds this OUT to a nonexistent element.
        # It is deliberately discarded, never assigned to a guessed guide field.
        return {}

    def interrupt(self):
        self._interrupted = "interrupted"
