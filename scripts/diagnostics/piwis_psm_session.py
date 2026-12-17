"""Retained PSM diagnostic-entry source semantics, with explicit observations.

No MCD, diagnostic link, device or vehicle operation runs here. The outer script
ignores the entry helper's Boolean; the helper can return True after catching a
group-registration failure. Keep those source behaviors observable, and reject
such results at the project's complete-source-result boundary. Neither a source
result nor the vendor's extended-session property qualifies a vehicle session.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib

from .piwis_compilation import inspect_compilation
from .piwis_psm_flow import inspect_psm_flow

_SCRIPT = "d74b09d7c361997ebad3db0e1e8f55daf739470ae970e24e29b949a97fc5f2b8"
_WRAPPER = "e7d23b57d078f449354061245ec56799582caa6ec9901e2f3127454722bae5df"
_DATATYPES = "c79ee77cd0806c355d927e2fc65e9e0365f2b8b78dbaea4a7f338c7bf6d06334"
_ENTRY_METHOD = "m_UKN_XQNPR4P741G7FFBF381"
_ENTRY_HASH = "30400f9a852789d3bd52de342046170300773b1664aafe2e6aab553b4ab3e154"
_ROOT_PARAMETER = "UKN_XMT40DFJ41RE5C81D8BB_0"
_ROOT_HASH = "01f83873a86782b3f8ae44ebce8e05b661ebb6ef7fb54f10030b3fa81166747b"
_WRAPPER_PARAMETER = "UKN_X769R0P341H8FFBF381_0"
_WRAPPER_HASH = "c657455a39196720f6ca5c9db79dba2fc2a3a67e142e0d84742f5a26efd77c86"
_LOCATION_KEY = "EcuSpecificsDBLocation"
_STAGES = frozenset(("context-read", "resolve-ecu", "blocked-check", "mcd-get", "enter-location",
                     "enter-mode", "enter-group", "cleanup-location", "cleanup-resolve", "cleanup-mcd", "cleanup-reserve",
                     "cleanup-view-mode", "cleanup-release", "cleanup-remove", "link-get",
                     "property-get", "available-group", "name-read", "context-write"))


@dataclass(frozen=True, eq=False)
class PsmSourceEcu:
    database_location: str | None
    short_name: str | None
    display_name: str | None

    def __post_init__(self):
        if any(value is not None and type(value) is not str for value in (
                self.database_location, self.short_name, self.display_name)):
            raise ValueError("psm-session-ecu-snapshot")


@dataclass(frozen=True)
class PsmSourceModeObservations:
    context_ecu: PsmSourceEcu | None
    blocked: bool
    enter_returned: bool
    runtime_link_exists: bool
    extended_session_property: str | None
    failures: tuple[str, ...] = ()

    def __post_init__(self):
        if (self.context_ecu is not None and type(self.context_ecu) is not PsmSourceEcu
                or any(type(value) is not bool for value in (
                    self.blocked, self.enter_returned, self.runtime_link_exists))
                or self.extended_session_property is not None and type(self.extended_session_property) is not str
                or type(self.failures) is not tuple or any(type(s) is not str or s not in _STAGES for s in self.failures)
                or len(set(self.failures)) != len(self.failures)):
            raise ValueError("psm-session-observation-snapshot")


@dataclass(frozen=True)
class PsmSourceModeResult:
    fields: dict
    operations: tuple[str, ...]
    caught_errors: tuple[str, ...]
    helper_returned: bool | None
    observations: PsmSourceModeObservations

    def __post_init__(self):
        if (type(self.fields) is not dict or type(self.operations) is not tuple
                or any(type(s) is not str or s not in _STAGES for s in self.operations)
                or type(self.caught_errors) is not tuple or any(type(s) is not str for s in self.caught_errors)
                or self.helper_returned is not None and type(self.helper_returned) is not bool
                or type(self.observations) is not PsmSourceModeObservations):
            raise ValueError("psm-session-result-snapshot")


@dataclass(frozen=True)
class PsmSourceEntrySnapshot:
    """Complete offline source result; grants no vehicle/session capability."""
    database_location: str
    ecu_short_name: str
    display_name: str | None
    extended_session_property: str


class _ObservedFailure(Exception):
    pass


class PsmRollerSourceSession:
    def __init__(self, workflow: bytes, node_runtime: bytes, *, wrapper_script: bytes,
                 entry_script: bytes, datatypes_jar: bytes):
        for raw, digest in ((wrapper_script, _WRAPPER), (entry_script, _SCRIPT), (datatypes_jar, _DATATYPES)):
            if type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != digest:
                raise ValueError("psm-session-source-fingerprint")
        inspect_psm_flow(workflow, node_runtime)
        for raw, kind, name, digest, expected_class in (
                (workflow, "CTS", _ROOT_PARAMETER, _ROOT_HASH, "ctspackage.CTc_X8R40DFJ413M5C81D8BB"),
                (wrapper_script, "Script", _WRAPPER_PARAMETER, _WRAPPER_HASH, "ctspackage.Scc_XO59R0P341C3FFBF381"),
                (entry_script, "Script", _ENTRY_METHOD, _ENTRY_HASH, "ctspackage.Scc_XB4AUUL14139FFBF381")):
            parsed = inspect_compilation(raw, kind)
            if parsed["fullyQualifiedClassName"] != expected_class:
                raise ValueError("psm-session-source-identity")
            methods = {m["name"]: m for m in parsed["classes"][0]["class"]["methods"]}
            if methods.get(name, {}).get("codeSha256") != digest:
                raise ValueError("psm-session-source-method")

    @staticmethod
    def prepare_psm_entry(fields: dict, *, context_attributes: dict, initial_ecu_name: str | None) -> dict:
        """Bind the root and wrapper's input names/defaults for this call only.

        The wrapper's useContextLocation=True is literal. A complete original
        wrapper flow, configuration lookup and the branch deciding when this
        embedded call runs are not executed by preparing these arguments.
        l10nEcuName is OUT, so its initial callee value must be supplied explicitly;
        the original ParameterPasser does not copy the caller's old name inward.
        """
        if type(fields) is not dict or fields.get("hasError") is not False:
            raise ValueError("psm-session-guide-state-unconfirmed")
        if "ecuData" not in fields:
            raise ValueError("psm-session-guide-current-input-missing")
        if initial_ecu_name is not None and type(initial_ecu_name) is not str:
            raise ValueError("psm-session-callee-output-initial-value")
        return {"ecuData": fields["ecuData"], "l10nEcuName": initial_ecu_name,
                "isEcuPresent": False, "useContextLocation": True, "contextAttributes": context_attributes}

    def apply_entry(self, fields: dict, *, observations: PsmSourceModeObservations) -> PsmSourceModeResult:
        """Evaluate source branches over snapshots and injected RuntimeExceptions.

        Cleanup models the false-entry path only (exit flag=False): reserve,
        release and remove. The cleanup ECU lookup returns the selected ECU;
        logical-link fallback resolution and view-mode behavior are not inferred.
        Callback effects, logs, native MCD and other-group teardown are external
        boundaries. Original caught failures remain in a separate error record.
        """
        if (type(fields) is not dict or any(type(k) is not str for k in fields)
                or type(observations) is not PsmSourceModeObservations
                or any(k not in fields for k in ("ecuData", "l10nEcuName", "isEcuPresent", "useContextLocation", "contextAttributes"))
                or fields["ecuData"] is not None and type(fields["ecuData"]) is not PsmSourceEcu
                or any(type(fields[k]) is not bool for k in ("isEcuPresent", "useContextLocation"))
                or type(fields["contextAttributes"]) is not dict
                or any(type(k) is not str for k in fields["contextAttributes"])):
            raise ValueError("psm-session-state-snapshot")
        state = dict(fields); state["isEcuPresent"] = False
        operations, errors = [], []
        helper_returned = None

        def call(stage):
            operations.append(stage)
            if stage in observations.failures:
                raise _ObservedFailure(stage)

        def cleanup(ecu):
            if ecu.database_location is None:
                return
            call("cleanup-resolve")
            call("cleanup-mcd")
            try:
                call("cleanup-reserve")
                call("cleanup-view-mode")
                call("cleanup-release")
            except _ObservedFailure as error:
                errors.append("cleanup:" + str(error))
            try:
                call("cleanup-remove")
            except _ObservedFailure as error:
                errors.append("cleanup:" + str(error))

        def enter(ecu):
            call("mcd-get")  # Outside this source helper's catch.
            if ecu is None:
                return False
            returned = False
            try:
                call("enter-location")
                call("enter-mode")
                returned = observations.enter_returned
                if returned:
                    call("enter-group")
                else:
                    call("cleanup-location")
                    cleanup(ecu)
            except _ObservedFailure as error:
                errors.append("helper:" + str(error))
            return returned

        def available():
            try:
                call("link-get")
                if observations.runtime_link_exists:
                    call("property-get")
                    return observations.extended_session_property == "OK"
                return False
            except _ObservedFailure as error:
                errors.append("availability:" + str(error))
                return False

        try:
            used_context = state["ecuData"] is None or state["useContextLocation"]
            if used_context:
                call("context-read")
                location = state["contextAttributes"].get(_LOCATION_KEY)
                if location is not None and type(location) is not str:
                    raise _ObservedFailure("context-location-cast")
                call("resolve-ecu")
                state["ecuData"] = observations.context_ecu
                if state["ecuData"] is None:
                    raise _ObservedFailure("resolved-ecu-null")
            ecu = state["ecuData"]
            call("blocked-check")  # The original only logs when True.
            helper_returned = enter(ecu)
            state["isEcuPresent"] = available()  # Original ignores helper_returned.
            if state["isEcuPresent"]:
                call("available-group")
            call("name-read")
            state["l10nEcuName"] = ecu.display_name
            if used_context:
                call("context-write")
                state["contextAttributes"][_LOCATION_KEY] = ecu.database_location
        except _ObservedFailure as error:
            errors.append("global:" + str(error))
        return PsmSourceModeResult(state, tuple(operations), tuple(errors), helper_returned, observations)

    @staticmethod
    def complete_source_entry(result: PsmSourceModeResult) -> PsmSourceEntrySnapshot:
        """Reject swallowed failures, blocked groups and stale availability.

        This returns an offline source snapshot only. Current physical link
        ownership, head/vehicle identity, time, wire session and safe exit still
        require a separately qualified client. This object is not a lease/token.
        """
        if (type(result) is not PsmSourceModeResult or result.caught_errors or result.helper_returned is not True
                or result.observations.blocked or result.fields.get("isEcuPresent") is not True):
            raise ValueError("psm-session-source-entry-incomplete")
        ecu = result.fields.get("ecuData")
        if (type(ecu) is not PsmSourceEcu or not ecu.database_location or not ecu.short_name
                or result.fields.get("l10nEcuName") != ecu.display_name
                or not result.observations.runtime_link_exists
                or result.observations.extended_session_property != "OK"):
            raise ValueError("psm-session-source-entry-unmatched")
        return PsmSourceEntrySnapshot(ecu.database_location, ecu.short_name, ecu.display_name, "OK")
