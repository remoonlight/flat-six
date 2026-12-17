"""Read a current PSM response snapshot; never reuse partial legacy outputs.

The source getter writes output fields incrementally and catches Throwable.
This project boundary instead returns a complete immutable result or raises.
DTO getters are snapshots, not vendor objects or runtime callback execution.
The request's vehicle/session ownership still belongs to the transport client.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib

from .piwis_compilation import inspect_compilation
from .piwis_database import inflated, string_table
from .piwis_psm_roller import PsmRollerSourceEvaluator, RollerSourceDecision, _LABEL_IDS
from .piwis_psm_flow import inspect_psm_flow
from .piwis_psm_presentation import PsmSourceText

_SCRIPT_SHA256 = "750993d589bf9bd2b4574a4db9ec39f87a6118a99ddea4bc087bc244168b96e7"
_UNICODE_INDEX_SHA256 = "19643297054e6ed02f9175e5ed536886219760fd4a1ccd9ecaf0c9b1c207e8ed"
_UNICODE_DATA_SHA256 = "3ea09d5f75ca83f534b4896c8066acdb9dbd90eca8ea55ad64545fe21bc73e43"
_METHOD = "m_UKN_XRP9ETH74153FFBF381"
_METHOD_SHA256 = "5fe76e05fba45126cc674a6b39c5fb0d105442dc14b09baa306a4382a144341d"
_GUIDE_ACTIONS = {
    "UKN_X7S40DFJ41IT5C81D8BB": ("result", "748e57ab1324159d1b9ff0441a2f5ce48ae9ae53d68d30ad759ca0eec71db333"),
    "UKN_XNS40DFJ41E85C81D8BB": ("stop", "dcb8d900409a87c7399c7ea8007f39a1f03b35e9f81b291fa878a865ed29edb3"),
    "UKN_XNS40DFJ41K35C81D8BB": ("start", "34ca5192c18f82de05762551d19eab9aec0d0551051d6236ec396de0f5f69990"),
}
_GUIDE_LABELS = {
    "start": (("routineStarted", 1), ("routineRuns", 2)),
    "stop": (("routineStoppedSuccessful_1", 1), ("routineStoppedSuccessful_2", 2)),
    "result": (("functionActive", 1), ("functionTerminated", 2)),
}


@dataclass(frozen=True)
class PsmSourceResponseValue:
    coded_text: str | None
    origin_text: str | None
    mcd_value_present: bool = True
    physical_value_present: bool = True

    def __post_init__(self):
        if (self.coded_text is not None and type(self.coded_text) is not str
                or self.origin_text is not None and type(self.origin_text) is not str
                or type(self.mcd_value_present) is not bool or type(self.physical_value_present) is not bool):
            raise ValueError("psm-response-value-snapshot")


@dataclass(frozen=True)
class PsmSourceResponseSnapshot:
    coded_values: tuple[str | None, ...]
    origin_texts: tuple[str | None, ...]


@dataclass(frozen=True)
class PsmCurrentReply:
    decision: RollerSourceDecision
    origin_text: str
    coded_text: str | None


class PsmRollerSourceResponses:
    def __init__(self, global_script: bytes, *, unicode_index_gz: bytes, unicode_data_gz: bytes):
        for raw, expected in ((global_script, _SCRIPT_SHA256), (unicode_index_gz, _UNICODE_INDEX_SHA256),
                              (unicode_data_gz, _UNICODE_DATA_SHA256)):
            if type(raw) is not bytes or hashlib.sha256(raw).hexdigest() != expected:
                raise ValueError("psm-response-source-fingerprint")
        data = inspect_compilation(global_script, 'Script')
        if (data['entityOID'] != 'Scc_X5ET4SO341EEFFBF381'
                or data['fullyQualifiedClassName'] != 'ctspackage.Scc_X5ET4SO341KEFFBF381'):
            raise ValueError("psm-response-source-identity")
        cls = next((c['class'] for c in data['classes']
                    if c['class']['name'] == 'ctspackage/Scc_X5ET4SO341KEFFBF381'), None)
        if cls is None:
            raise ValueError("psm-response-source-class")
        method = next((m for m in cls['methods'] if m['name'] == _METHOD), None)
        if method is None or method['codeSha256'] != _METHOD_SHA256:
            raise ValueError("psm-response-source-method")
        strings = string_table(inflated(unicode_index_gz), inflated(unicode_data_gz), unicode=True)
        labels = {value for action, ids in _LABEL_IDS.items() if action != 'mode' for value in ids.values()}
        self._texts = {}
        for key in labels:
            text = strings.get(key, {}).get('text')
            if type(text) is not str or not text:
                raise ValueError("psm-response-source-label-missing")
            self._texts[key] = text

    @staticmethod
    def read_current(values: list[PsmSourceResponseValue]) -> PsmSourceResponseSnapshot:
        if type(values) is not list or not values:
            raise ValueError("psm-response-current-values-required")
        # Freeze the list before inspecting it. Source results are immutable
        # snapshots here; no repeated calls to changing or user-defined getters.
        rows = tuple(values)
        if any(type(row) is not PsmSourceResponseValue or not row.mcd_value_present for row in rows):
            raise ValueError("psm-response-current-value-incomplete")
        return PsmSourceResponseSnapshot(tuple(row.coded_text for row in rows),
                                        tuple(row.origin_text if row.physical_value_present else None for row in rows))

    def evaluate_current(self, action: str, payload: bytes, values: list[PsmSourceResponseValue], *,
                         evaluator: PsmRollerSourceEvaluator, first_request: bool | None = None) -> PsmCurrentReply:
        """Join the exact positive PDU to its single decoded source status.

        Every supported PSM positive PDU has one status byte/DOP. Extra result
        rows, missing text or a text/PDU mismatch cannot become a current reply.
        This does not prove that a PDU belongs to the current vehicle/request.
        """
        if type(evaluator) is not PsmRollerSourceEvaluator:
            raise ValueError("psm-response-source-evaluator-required")
        decision = evaluator.evaluate_positive_reply(action, payload, first_request=first_request)
        snapshot = self.read_current(values)
        if len(snapshot.coded_values) != 1:
            raise ValueError("psm-response-status-count")
        text = snapshot.origin_texts[0]
        if text != self._texts[decision.reply.physical_label_id]:
            raise ValueError("psm-response-status-text-mismatch")
        return PsmCurrentReply(decision, text, snapshot.coded_values[0])


class PsmRollerSourceReplyActions:
    """Join three own actions to a complete, explicitly supplied current reply.

    This boundary requires the exact source configuration labels and exact
    current origin text already passed into the guide. It deliberately does
    not emulate arbitrary/mutated configuration text, Java string casing or
    partial getter outputs. With these qualified inputs, source PDU decisions
    and original text comparisons agree. No request/session ownership, physical
    freshness or safe stopping is established by caller-supplied reply data.
    """

    def __init__(self, workflow: bytes, node_runtime: bytes, *, responses, evaluator):
        model = inspect_psm_flow(workflow, node_runtime)
        if type(responses) is not PsmRollerSourceResponses or type(evaluator) is not PsmRollerSourceEvaluator:
            raise ValueError("psm-reply-actions-source-readers-required")
        methods = {m["name"]: m for m in inspect_compilation(workflow)["classes"][0]["class"]["methods"]}
        nodes = {n["oid"]: n for n in model["model"]["nodes"]}
        if any(nodes.get(oid, {}).get("nodeType") != 12
               or methods.get("m_" + oid, {}).get("codeSha256") != digest
               for oid, (_, digest) in _GUIDE_ACTIONS.items()):
            raise ValueError("psm-reply-actions-source-binding")
        self._responses, self._evaluator = responses, evaluator

    @property
    def action_ids(self):
        return tuple(_GUIDE_ACTIONS)

    def apply_current(self, node_oid, fields, *, payload, values):
        if type(node_oid) is not str or node_oid not in _GUIDE_ACTIONS:
            raise ValueError("psm-reply-actions-node-unsupported")
        if (type(fields) is not dict or any(type(k) is not str for k in fields)
                or type(fields.get("hasError")) is not bool
                or type(fields.get("step")) is not int or not -(2**31) <= fields["step"] < 2**31):
            raise ValueError("psm-reply-actions-current-state-required")
        action = _GUIDE_ACTIONS[node_oid][0]
        for name, code in _GUIDE_LABELS[action]:
            expected = self._responses._texts[_LABEL_IDS[action][code]]
            if type(fields.get(name)) is not str or fields[name] != expected:
                raise ValueError("psm-reply-actions-configuration-mismatch:" + name)
        current = fields.get("l10nFirstServiceResult")
        if type(current) is not PsmSourceText:
            raise ValueError("psm-reply-actions-current-guide-text-required")
        reply = self._responses.evaluate_current(action, payload, values, evaluator=self._evaluator,
            first_request=fields.get("firstReqRoutine") if action == "result" else None)
        if current.origin_text != reply.origin_text:
            raise ValueError("psm-reply-actions-current-guide-text-mismatch")
        state = dict(fields)
        if action == "result":
            state["step"] = reply.decision.source_step
        else:
            state["hasError"] = reply.decision.source_has_error
        return state
