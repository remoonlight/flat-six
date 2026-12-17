"""Current service-call snapshots for the retained PSM guide, without I/O.

The selected global implementation builds a STRING table key only for a
nonempty key, and enables translation only when both PDR flags are true.
PSM's embedded calls leave resultFilter unbound; nonempty filters need a
separately qualified Java-regex binding. No vendor service or transport is
loaded here. A prepared call does not establish vehicle/session eligibility.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib

from .piwis_compilation import inspect_compilation
from .piwis_psm_flow import inspect_psm_flow
from .piwis_psm_layers import PsmRollerLayerReferences
from .piwis_psm_response import PsmRollerSourceResponses, PsmSourceResponseSnapshot, PsmSourceResponseValue
from .piwis_psm_roller import PsmRollerSourceEvaluator

_SCRIPT_SHA256 = "18d60b8dba2783df049950a7823142dafdb9215c5b2f6c971208e8f19a362e9c"
_CLASS = "ctspackage/Scc_XA5B83T141E2FFBF381"
_METHODS = {
    "m_UKN_XTK9LIR3413GFFBF381": "2f967b6709abf4a4e00e322cf08d47c0cfd85fb0e2f2b7a840e72509b8339b22",
    "m_UKN_XV8M0P36417SFFBF381": "8b1485eee7e82ec8420d2ece6c69c415df4bdecce306bede7202fb9e569a91e8",
}
_CALLS = {
    "UKN_X7S40DFJ41F15C81D8BB": ("start", "serviceRollenModusStart", "ace76ca3452e2ed17133d2e9cf317c6022a93439f97529d057977df16fcc14c7"),
    "UKN_X7S40DFJ41DU5C81D8BB": ("result", "serviceRollenModusRequest", "5c95d41277e43847fa17987988081b372340a55490456c514339ac04b064d0e6"),
    "UKN_XNS40DFJ41G65C81D8BB": ("stop", "serviceRollenModusStop", "b2d547ddf2dede13ec61ec0adeec0cbc0823c0514bfb31dbfd5b74019057b2a7"),
}


@dataclass(frozen=True)
class PsmSourceServiceCall:
    node_oid: str
    action: str
    database_location: str
    service_short_name: str
    request_parameters: tuple[str | None, ...]
    table_key: str | None
    translate_results: bool

    def __post_init__(self):
        if (type(self.node_oid) is not str or self.node_oid not in _CALLS
                or self.action != _CALLS[self.node_oid][0]
                or type(self.database_location) is not str or not self.database_location
                or type(self.service_short_name) is not str or not self.service_short_name
                or type(self.request_parameters) is not tuple
                or any(v is not None and type(v) is not str for v in self.request_parameters)
                or self.table_key is not None and type(self.table_key) is not str
                or type(self.translate_results) is not bool):
            raise ValueError("psm-execution-call-snapshot-invalid")


class PsmRollerSourceExecution:
    """Bind the guide's three calls to the selected global service arguments.

    prepare_current freezes explicit source state; it never uses a previous
    call/result or invokes getters. complete_current accepts only a complete
    current result snapshot. The vendor script keeps tmpResultList after a
    failed execution; this project boundary deliberately has no such cache.
    Request ownership, deadlines, session entry and safe stopping remain with
    the still-unqualified vehicle client. This class is not registered there.
    """

    def __init__(self, workflow: bytes, node_runtime: bytes, global_script: bytes):
        if type(global_script) is not bytes or hashlib.sha256(global_script).hexdigest() != _SCRIPT_SHA256:
            raise ValueError("psm-execution-source-fingerprint")
        model = inspect_psm_flow(workflow, node_runtime)
        if model["unresolvedNodeReferences"]:
            raise ValueError("psm-execution-source-unresolved")
        guide_methods = {m["name"]: m for m in inspect_compilation(workflow)["classes"][0]["class"]["methods"]}
        for oid, (_, _, digest) in _CALLS.items():
            if guide_methods.get(oid + "_0", {}).get("codeSha256") != digest:
                raise ValueError("psm-execution-guide-binding")
        compiled = inspect_compilation(global_script, "Script")
        if (compiled["entityOID"] != "Scc_XA5B83T141D2FFBF381"
                or compiled["fullyQualifiedClassName"] != _CLASS.replace("/", ".")):
            raise ValueError("psm-execution-source-identity")
        cls = next((c["class"] for c in compiled["classes"] if c["class"]["name"] == _CLASS), None)
        methods = {m["name"]: m for m in cls["methods"]} if cls else {}
        if any(methods.get(name, {}).get("codeSha256") != digest for name, digest in _METHODS.items()):
            raise ValueError("psm-execution-source-method")

    @property
    def node_ids(self):
        return tuple(_CALLS)

    def prepare_current(self, node_oid: str, fields: dict, *, database_location: str,
                        pdr_active: bool, translate_results_with_pdr: bool = True,
                        table_row_key: str | None = None,
                        result_filter: tuple[str, ...] | None = None) -> PsmSourceServiceCall:
        if type(node_oid) is not str or node_oid not in _CALLS:
            raise ValueError("psm-execution-node-unsupported")
        if type(fields) is not dict or any(type(k) is not str for k in fields):
            raise ValueError("psm-execution-state-type")
        if fields.get("hasError") is not False:
            raise ValueError("psm-execution-prior-error-or-unknown")
        action, service_field, _ = _CALLS[node_oid]
        service, parameters = fields.get(service_field), fields.get("requestParametersList")
        if (type(database_location) is not str or not database_location
                or type(service) is not str or not service
                or type(parameters) is not list
                or any(v is not None and type(v) is not str for v in parameters)):
            raise ValueError("psm-execution-current-input-incomplete")
        if type(pdr_active) is not bool or type(translate_results_with_pdr) is not bool:
            raise ValueError("psm-execution-translation-flags")
        if table_row_key is not None and type(table_row_key) is not str:
            raise ValueError("psm-execution-table-key-type")
        if result_filter is not None and (type(result_filter) is not tuple or result_filter):
            raise ValueError("psm-execution-result-filter-unqualified")
        return PsmSourceServiceCall(node_oid, action, database_location, service, tuple(parameters),
                                    table_row_key if table_row_key else None,
                                    pdr_active and translate_results_with_pdr)

    @staticmethod
    def complete_current(values: list[PsmSourceResponseValue], *, execution_succeeded: bool
                         ) -> PsmSourceResponseSnapshot:
        if execution_succeeded is not True:
            raise ValueError("psm-execution-current-call-failed-or-unknown")
        # Empty/null/partial results cannot stand in for a current status. This
        # is stricter than the original's empty result on null/empty returns.
        return PsmRollerSourceResponses.read_current(values)

    @staticmethod
    def encode_source_request(call: PsmSourceServiceCall, *, layer: PsmRollerLayerReferences,
                              evaluator: PsmRollerSourceEvaluator) -> bytes:
        """Join guide -> current parameters -> inherited service -> source PDU.

        This is an offline source join. The layer object denotes a retained
        source variant, not a current vehicle identity or a transport lease.
        """
        if type(call) is not PsmSourceServiceCall or call.node_oid not in _CALLS:
            raise ValueError("psm-execution-prepared-call-required")
        action, field, _ = _CALLS[call.node_oid]
        if (type(layer) is not PsmRollerLayerReferences or call.action != action
                or call.database_location != layer.database_access_key
                or type(evaluator) is not PsmRollerSourceEvaluator):
            raise ValueError("psm-execution-source-context-mismatch")
        services = dict(layer.services)
        reference = services.get({"start": "RollenmodusStartRoutine", "result": "RollenmodusRequestRoutineResults",
                                  "stop": "RollenmodusStopRoutine"}[action])
        if reference is None or call.service_short_name != reference.service_name:
            raise ValueError("psm-execution-source-service-mismatch:" + field)
        if call.table_key is not None:
            raise ValueError("psm-execution-guide-table-key-unqualified")
        if action == "start":
            if len(call.request_parameters) != 1:
                raise ValueError("psm-execution-start-parameter-count")
            return evaluator.encode_start_selection(call.request_parameters[0])
        if call.request_parameters:
            raise ValueError("psm-execution-stale-request-parameters")
        return evaluator.encode_control_request(action)
