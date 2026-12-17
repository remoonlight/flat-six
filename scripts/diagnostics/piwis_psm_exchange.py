"""Owned PSM service/response wrapper lifetimes, without any transport.

The seven-node global service wrapper yields one source request observation.
The five-node getter consumes only that completed wrapper's current values.
Their actual/formal mappings are pinned; missing error-handler execution,
native MCD, physical request freshness and concurrent scheduling remain open.
An owned local operation or successful source PDU is not vehicle eligibility.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib

from .piwis_compilation import inspect_compilation
from .piwis_psm_flow import _literal_array, inspect_psm_flow
from .piwis_psm_execution import PsmRollerSourceExecution
from .piwis_psm_layers import PsmRollerLayerReferences
from .piwis_psm_response import PsmRollerSourceResponses, PsmRollerSourceReplyActions
from .piwis_psm_roller import PsmRollerSourceEvaluator
from .piwis_psm_session import PsmSourceEcu
from .piwis_psm_presentation import PsmSourceText

_SERVICE_CLASS = "Scc_XA5B83T141E2FFBF381"
_RESPONSE_CLASS = "Scc_X5ET4SO341KEFFBF381"
_SERVICE_ROOT = "UKN_X96B83T141G2FFBF381"
_EXECUTE = "UKN_XTK9LIR3413GFFBF381"
_DECISION = "UKN_XQ5VHQT141NFFFBF381"
_SET_RESULTS = "UKN_XV8M0P36417SFFBF381"
_SUCCESS_END = "UKN_XGEFMQT1412GFFBF381"
_ERROR_HANDLER = "UKN_X3EG3R1341NEFFBF381"
_GET_ROOT = "UKN_XLET4SO341GFFFBF381"
_GET_BODY = "UKN_XRP9ETH74153FFBF381"
_GET_END = "UKN_XLET4SO341CFFFBF381"
# (getter, own reply action) for the same outstanding source service.
_FOLLOWUP = {
    "start": ("UKN_X7S40DFJ41335C81D8BB", "UKN_XNS40DFJ41K35C81D8BB"),
    "result": ("UKN_XOR40DFJ41RS5C81D8BB", "UKN_X7S40DFJ41IT5C81D8BB"),
    "stop": ("UKN_XNS40DFJ41T75C81D8BB", "UKN_XNS40DFJ41E85C81D8BB"),
}


@dataclass(frozen=True, eq=False)
class PsmSourceServiceOperation:
    node_oid: str
    source_call: object
    request_pdu: bytes


@dataclass(frozen=True, eq=False)
class PsmSourceServiceErrorCall:
    node_oid: str
    target_oid: str
    arguments: tuple

    def argument_snapshot(self): return dict(self.arguments)


class PsmRollerSourceExchange:
    def __init__(self, workflow: bytes, node_runtime: bytes, *, execution_script: bytes,
                 response_script: bytes, responses, evaluator):
        inspect_psm_flow(workflow, node_runtime)
        if (type(responses) is not PsmRollerSourceResponses
                or type(evaluator) is not PsmRollerSourceEvaluator
                or type(response_script) is not bytes
                or hashlib.sha256(response_script).hexdigest() != "750993d589bf9bd2b4574a4db9ec39f87a6118a99ddea4bc087bc244168b96e7"):
            raise ValueError("psm-exchange-source-readers-required")
        self.execution = PsmRollerSourceExecution(workflow, node_runtime, execution_script)
        self.responses, self.evaluator = responses, evaluator
        self.reply_actions = PsmRollerSourceReplyActions(workflow, node_runtime, responses=responses, evaluator=evaluator)
        self.service_nodes = self._nodes(execution_script, _SERVICE_CLASS, 7)
        self.response_nodes = self._nodes(response_script, _RESPONSE_CLASS, 5)
        methods = {m["name"]: m for m in inspect_compilation(workflow)["classes"][0]["class"]["methods"]}
        if any(methods.get(oid + "_0", {}).get("codeSha256") !=
               "2bde2bd3c1a76a53077d0e651668fa7fd11d9ec9fd37563c3f051ea48d3c379b"
               for oid, _ in _FOLLOWUP.values()):
            raise ValueError("psm-exchange-response-parent-binding")

    @staticmethod
    def _nodes(raw, owner, count):
        parsed = inspect_compilation(raw, "Script")
        if parsed["fullyQualifiedClassName"] != "ctspackage." + owner:
            raise ValueError("psm-exchange-wrapper-identity")
        methods = {m["name"]: m for m in parsed["classes"][0]["class"]["methods"]}
        table = _literal_array(methods["nodeDescriptions" + owner + "_0"])
        nodes = {n["oid"]: n for n in table["values"]}
        if len(nodes) != count or table["defaultNullSlots"] or any(n["isIgnored"] or n["shouldStartAsynchronously"] for n in nodes.values()):
            raise ValueError("psm-exchange-wrapper-shape")
        return nodes

    @property
    def service_node_ids(self):
        return self.execution.node_ids

    def start_service(self, node_oid, fields, *, layer, pdr_active):
        if (type(fields) is not dict or type(fields.get("ecuData")) is not PsmSourceEcu
                or type(layer) is not PsmRollerLayerReferences
                or fields["ecuData"].database_location != layer.database_access_key):
            raise ValueError("psm-exchange-current-source-ecu-required")
        call = self.execution.prepare_current(node_oid, fields, database_location=layer.database_access_key,
                                              pdr_active=pdr_active)
        request = self.execution.encode_source_request(call, layer=layer, evaluator=self.evaluator)
        first = fields.get("firstReqRoutine") if call.action == "result" else None
        if call.action == "result" and type(first) is not bool:
            raise ValueError("psm-exchange-first-request-required")
        return PsmSourceServiceFrame(self, call, request, layer, pdr_active, fields["ecuData"], first)


class PsmSourceServiceFrame:
    def __init__(self, source, call, request, layer, pdr_active, ecu, first):
        self._source, self._call, self._layer, self._pdr = source, call, layer, pdr_active
        self._ecu, self._first = ecu, first
        self._operation = PsmSourceServiceOperation(_EXECUTE, call, request)
        self._current, self._pending, self._end, self._interrupted = _SERVICE_ROOT, None, False, None
        self._trace = []
        self._payload, self._values = None, None
        self._response = None
        # Parent metadata declares all three outputs OUT. Never import the
        # guide's old result, error flag or error message as wrapper outputs.
        self._state = dict(ecuData=ecu, serviceShortName=call.service_short_name,
            requestParameter=list(call.request_parameters), resultList=[], hasError=False,
            l10nErrorMessage=None, resultFilter=[], tableRowKey="",
            updateSubDescriptionOnError=True, updateButtonsOnError=True, translateResultsWithPdr=True,
            scriptName="DEPRECATED_DSA_MCD_ExecuteService_V1", tmpResultList=[])

    @property
    def call(self): return self._call

    @property
    def fields(self): return dict(self._state)

    @property
    def trace(self): return tuple(self._trace)

    @property
    def interrupted(self): return self._interrupted

    @property
    def source_end_reached(self): return self._end

    def advance(self):
        if self._interrupted is not None or self._end: return None
        if self._pending is not None: return self._pending
        for _ in range(7):
            oid = self._current
            if oid == _EXECUTE:
                self._validate_unbound_formals()
                self._state["resultList"] = []  # Source assignment before executeServiceUsingShortname.
                self._pending = self._operation
                return self._pending
            if oid == _ERROR_HANDLER:
                self._pending = PsmSourceServiceErrorCall(oid, "Scc_XJUCBQ1341U4FFBF381", (
                    ("l10nErrorMessage", self._state["l10nErrorMessage"]),
                    ("updateSubDescriptionOnError", True), ("updateButtonsOnError", True)))
                return self._pending  # Missing body: no success acknowledgement API.
            if oid == _DECISION:
                nxt = _ERROR_HANDLER if self._state["hasError"] else _SET_RESULTS
            elif oid == _SET_RESULTS:
                self._state["resultList"] = self._state["tmpResultList"]
                nxt = self._source.service_nodes[oid]["oidNext"]
            elif oid == _SUCCESS_END:
                self._end = True; nxt = None
            elif oid == _SERVICE_ROOT:
                nxt = self._source.service_nodes[oid]["oidNext"]
            else:
                raise ValueError("psm-exchange-unqualified-service-node")
            self._trace.append(oid); self._current = nxt
            if self._end: return None
        raise ValueError("psm-exchange-service-step-budget")

    def _validate_unbound_formals(self):
        # These are this guide's unbound/default formals, not user overrides.
        # A changed filter would require the unqualified Java-regex path.
        if (type(self._state["resultFilter"]) is not list or self._state["resultFilter"]
                or self._state["tableRowKey"] != ""
                or any(self._state[name] is not True for name in
                       ("updateSubDescriptionOnError", "updateButtonsOnError", "translateResultsWithPdr"))):
            self.interrupt()
            raise ValueError("psm-exchange-unbound-formals-changed")

    def _owned(self, operation):
        if (self._interrupted is not None or self._pending is not self._operation
                or operation is not self._operation):
            raise ValueError("psm-exchange-stale-or-foreign-operation")
        self._validate_unbound_formals()
        if (self._state["ecuData"] != self._ecu
                or self._state["serviceShortName"] != self.call.service_short_name
                or tuple(self._state["requestParameter"]) != self.call.request_parameters):
            self.interrupt()
            raise ValueError("psm-exchange-source-inputs-changed")

    def complete_service(self, operation, *, payload, values, execution_succeeded):
        self._owned(operation)
        if execution_succeeded is not True:
            self.interrupt(); return
        try:
            self._source.responses.evaluate_current(self.call.action, payload, values,
                evaluator=self._source.evaluator, first_request=self._first)
        except Exception:
            self.interrupt(); raise
        self._payload, self._values = payload, tuple(values)
        self._state["tmpResultList"] = list(self._values)  # Explicit stable DTO boundary.
        self._trace.append(_EXECUTE); self._pending = None
        self._current = self._source.service_nodes[_EXECUTE]["oidNext"]

    def fail_known_service(self, operation, *, error_message):
        """An explicit known exception observation, not an unknown wire result.

        Original error translation/Throwable construction is an adapter input.
        Error handling remains held at the unretained source script.
        """
        self._owned(operation)
        if type(error_message) is not PsmSourceText:
            raise ValueError("psm-exchange-current-error-observation-required")
        self._state.update(hasError=True, l10nErrorMessage=error_message)
        self._trace.append(_EXECUTE); self._pending = None
        self._current = self._source.service_nodes[_EXECUTE]["oidNext"]

    def validate_guide_inputs(self, fields):
        if type(fields) is not dict or fields.get("ecuData") != self._ecu:
            raise ValueError("psm-exchange-source-inputs-changed")
        current = self._source.execution.prepare_current(self.call.node_oid, fields,
            database_location=self._layer.database_access_key, pdr_active=self._pdr)
        if current != self.call or (self.call.action == "result" and fields.get("firstReqRoutine") is not self._first):
            raise ValueError("psm-exchange-source-inputs-changed")

    def return_to_psm_guide(self):
        if (not self._end or self._interrupted is not None or self._values is None
                or self._state["hasError"] is not False
                or type(self._state["resultList"]) is not list
                or self._state["resultList"] is not self._state["tmpResultList"]
                or tuple(self._state["resultList"]) != self._values):
            raise ValueError("psm-exchange-service-not-complete")
        return dict(serviceResultList=self._state["resultList"], hasError=False, l10nErrorMessage=None)

    def start_response(self, node_oid, fields):
        self.return_to_psm_guide(); self.validate_guide_inputs(fields)
        if (node_oid != _FOLLOWUP[self.call.action][0]
                or fields.get("serviceResultList") is not self._state["resultList"]
                or tuple(fields["serviceResultList"]) != self._values):
            raise ValueError("psm-exchange-current-service-result-mismatch")
        if self._response is None:
            self._response = PsmSourceResponseFrame(self)
        elif self._response._consumed:
            raise ValueError("psm-exchange-response-already-consumed")
        return self._response

    def interrupt(self): self._interrupted = "service-failed-or-interrupted"


class PsmSourceResponseFrame:
    def __init__(self, service):
        self.service = service
        self._current, self._end, self._interrupted, self._consumed = _GET_ROOT, False, None, False
        self._trace = []
        self._state = dict(serviceResult=service._state["resultList"], serviceResult_AsMCDValues=[],
            serviceResult_AsL10nTextList=[], serviceResult_firstMCDValue="",
            serviceResult_firstL10nText=None, scriptName="DSA_MCD_Service_GetResponse")

    @property
    def fields(self): return dict(self._state)

    @property
    def trace(self): return tuple(self._trace)

    @property
    def interrupted(self): return self._interrupted

    @property
    def source_end_reached(self): return self._end

    def advance(self):
        if self._interrupted is not None or self._end: return None
        try:
            self.service.return_to_psm_guide()
            for _ in range(5):
                oid = self._current
                if oid == _GET_BODY:
                    if tuple(self._state["serviceResult"]) != self.service._values:
                        raise ValueError("psm-exchange-current-service-result-mismatch")
                    snap = self.service._source.responses.read_current(self._state["serviceResult"])
                    texts = [PsmSourceText(text) for text in snap.origin_texts]
                    self._state.update(serviceResult_AsMCDValues=snap.coded_values,
                        serviceResult_AsL10nTextList=texts, serviceResult_firstMCDValue=snap.coded_values[0],
                        serviceResult_firstL10nText=texts[0])
                elif oid == _GET_END:
                    self._end = True
                elif oid not in (_GET_ROOT, "UKN_X1T9A3NG4114462B872D", "UKN_XS77BM18J00ACI7Q7"):
                    raise ValueError("psm-exchange-unqualified-response-node")
                self._trace.append(oid); self._current = self.service._source.response_nodes[oid]["oidNext"]
                if self._end: return None
        except Exception:
            self.interrupt(); raise
        raise ValueError("psm-exchange-response-step-budget")

    def return_to_psm_guide(self):
        self.service.return_to_psm_guide()
        if not self._end or self._interrupted is not None or self._consumed:
            raise ValueError("psm-exchange-response-not-complete")
        return dict(l10nFirstServiceResult=self._state["serviceResult_firstL10nText"])

    def consume_reply_action(self, node_oid, fields):
        current = self.return_to_psm_guide()["l10nFirstServiceResult"]
        self.service.validate_guide_inputs(fields)
        if (node_oid != _FOLLOWUP[self.service.call.action][1]
                or fields.get("l10nFirstServiceResult") is not current
                or fields.get("serviceResultList") is not self._state["serviceResult"]
                or tuple(fields["serviceResultList"]) != self.service._values):
            raise ValueError("psm-exchange-current-reply-owner-mismatch")
        state = self.service._source.reply_actions.apply_current(node_oid, fields,
            payload=self.service._payload, values=list(self.service._values))
        self._consumed = True
        return state

    def interrupt(self): self._interrupted = "response-failed-or-interrupted"
