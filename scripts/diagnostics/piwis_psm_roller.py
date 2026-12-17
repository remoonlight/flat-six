"""Offline application-message codec and source response decisions for PSM.

Original field positions, types, table key and text mappings are source-bound.
There is no transport or recipe registration here. This does not establish
vehicle/software applicability, safe-stop rules or a complete guided job.
"""
from __future__ import annotations

from dataclasses import dataclass
import hashlib
from types import MappingProxyType

from .piwis_constraints import read_uint32_constraint


SOURCE_LIBRARY_SHA256 = "917bf402b50652476d5e30318ae918bc2bde0e35d0b03eeb52c3d1ac207cde0b"
SOURCE_DATABASE_SHA256 = "f7ad150df00ca4223f489725377665b254b6543527b6dc8d1199632a58f22d11"
SOURCE_FLOW_SHA256 = "64d5375ee5d21e20a0ae5191a44b1b45a15b3c61bb0e5abbe7c95997efbadaf3"
SOURCE_CONFIG_SHA256 = "edd88024791edbcd16569bb4a5011188d64f00110aab29171be320ecd5fe6e93"

# Exact original constraint records, joined to the four fully loaded PSM DOPs.
_CONSTRAINT_SOURCES = {
    "mode": "daf1be7770107752eab23c124667ee7d55dbbeb56708308713dff6a527f6aa42",
    "start": "78f3a94845416b0b752e42a037836594cc7b046ab737d77eb68127f2d09cce68",
    "stop": "3d89f6cc872aac0f4fb88ca56ac5a46abf42a97d13b4b2e1f6ab3bf2c5ef76e6",
    "result": "5ea526ff9edc0d8dcba5b6f9b732e582cb5dafb2d0107677020e9395997b4ed1",
}
_CONTROL = {"start": 1, "stop": 2, "result": 3}
_LABEL_IDS = {
    "mode": {0: 1797771462, 1: 1422472009, 254: 745630811, 255: 1061433240},
    "start": {1: 1131688387, 2: 1213685914, 3: 14363739, 4: 282816688, 7: 1183684872},
    "stop": {1: 1213037931, 2: 892426959, 3: 834127547, 4: 1062744333},
    "result": {0: 498310132, 1: 1507306295, 2: 1066780979, 3: 1012096539, 4: 282816688, 7: 1183684872},
}
# Complete origin-text choices from the same fully loaded mode DOP. The CTS
# passes the selected holder's origin text, not either legacy ReqParam string.
_MODE_SOURCE_TEXT = {
    0: "Der Rollenmodus besteht über Zündungszyklen hinweg (Einachsrolle)",
    1: "Der Rollenmodus besteht über Zündungszyklen hinweg (Zweiachsrolle)",
    254: "Der Rollenmodus wird mit dem nächsten Zündungszyklus, SW-Reset oder Stop Request beendet (Zweiachsrolle)",
    255: "Der Rollenmodus wird mit dem nächsten Zündungszyklus, SW-Reset oder Stop Request beendet (Einachsrolle)",
}


@dataclass(frozen=True)
class RollerSourceReply:
    action: str
    status_code: int
    physical_label_id: int


@dataclass(frozen=True)
class RollerSourceDecision:
    reply: RollerSourceReply
    # Original CTS fields; None means unchanged by this source method. These
    # are not a completed job or a safe-stop declaration.
    source_has_error: bool | None
    source_step: int | None


class PsmRollerSourceCodec:
    def __init__(self, constraint_records: dict[str, bytes]):
        if type(constraint_records) is not dict or set(constraint_records) != set(_CONSTRAINT_SOURCES):
            raise ValueError("psm-roller-constraint-records-required")
        constraints = {}
        for role, digest in _CONSTRAINT_SOURCES.items():
            constraint = read_uint32_constraint(constraint_records[role], expected_sha256=digest)
            if (constraint.domain.lower, constraint.domain.upper) != (0, 255) or {
                n for n in range(256) if constraint.accepts(n)
            } != set(_LABEL_IDS[role]):
                raise ValueError("psm-roller-constraint-mapping-mismatch")
            constraints[role] = constraint
        self._constraints = MappingProxyType(constraints)

    def mode_label_id(self, value: int) -> int:
        """Return the original text-pool ID; no inferred vehicle applicability."""
        if not self._constraints["mode"].accepts(value):
            raise ValueError("psm-roller-mode-invalid")
        return _LABEL_IDS["mode"][value]

    def mode_code_for_label_id(self, label_id: int) -> int:
        """Invert an exact original mode option, without prefix/text guessing."""
        if type(label_id) is int:
            for code, source_label in _LABEL_IDS["mode"].items():
                if source_label == label_id and self._constraints["mode"].accepts(code):
                    return code
        raise ValueError("psm-roller-mode-label-invalid")

    def mode_code_for_source_text(self, text: str) -> int:
        """Match a complete original choice; no prefixes or default axle mode."""
        if type(text) is str:
            for code, original in _MODE_SOURCE_TEXT.items():
                if text == original:
                    self.mode_label_id(code)
                    return code
        raise ValueError("psm-roller-mode-text-invalid")

    def encode_request(self, action: str, *, mode: int | None = None) -> bytes:
        """Encode the source application PDU, without opening a vehicle session."""
        if not isinstance(action, str) or action not in _CONTROL:
            raise ValueError("psm-roller-action-invalid")
        if action == "start":
            self.mode_label_id(mode)
        elif mode is not None:
            raise ValueError("psm-roller-mode-not-applicable")
        # The table's decimal key "10" is UINT32 with a 16-bit high/low field.
        # Start adds its one-byte mode; stop/result have no request structure.
        prefix = bytes((0x31, _CONTROL[action])) + (10).to_bytes(2, "big")
        return prefix + bytes((mode,)) if action == "start" else prefix

    def decode_positive_reply(self, action: str, payload: bytes) -> RollerSourceReply:
        """Require the outstanding action and a complete source positive PDU.

        A positive PDU alone does not mean the maintenance job succeeded. Return
        its original status and text-pool ID for the still-unqualified workflow.
        Negative/pending, truncated, extended and unknown replies are rejected.
        """
        if not isinstance(action, str) or action not in _CONTROL:
            raise ValueError("psm-roller-action-invalid")
        if type(payload) is not bytes or len(payload) != 5:
            raise ValueError("psm-roller-positive-response-length")
        if payload[:4] != bytes((0x71, _CONTROL[action], 0, 10)):
            raise ValueError("psm-roller-positive-response-mismatch")
        status = payload[4]
        if not self._constraints[action].accepts(status):
            raise ValueError("psm-roller-status-unqualified")
        return RollerSourceReply(action, status, _LABEL_IDS[action][status])


class PsmRollerSourceEvaluator:
    """Bind the retained CTS mode selection and reply decisions, without I/O.

    Config and flow fingerprints bind these rules to the inspected guide. The
    codec separately binds the response table and rejects incomplete/unknown
    PDUs. Result steps retain the original numbers; no job outcome, cancellation,
    exit or resume qualification is inferred from them. first_request is the
    original firstReqRoutine flag; this helper does not advance that state.
    """

    def __init__(self, constraint_records: dict[str, bytes], *, workflow: bytes, config: bytes):
        if (type(workflow) is not bytes or hashlib.sha256(workflow).hexdigest() != SOURCE_FLOW_SHA256
                or type(config) is not bytes or hashlib.sha256(config).hexdigest() != SOURCE_CONFIG_SHA256):
            raise ValueError("psm-roller-response-source-mismatch")
        self._codec = PsmRollerSourceCodec(constraint_records)

    def encode_start_selection(self, source_text: str) -> bytes:
        """Encode the exact selected origin text used by the original CTS.

        m_UKN_X7S40DFJ41715C81D8BB passes the first parameter holder's
        getL10nScreenValue().getOText(). Missing/ambiguous choices are rejected
        here rather than producing an empty or stale parameter list.
        """
        mode = self._codec.mode_code_for_source_text(source_text)
        return self._codec.encode_request("start", mode=mode)

    def encode_control_request(self, action: str) -> bytes:
        """Encode an empty-parameter source stop/result request offline."""
        if type(action) is not str or action not in ("stop", "result"):
            raise ValueError("psm-roller-control-action-invalid")
        return self._codec.encode_request(action)

    def evaluate_positive_reply(self, action: str, payload: bytes, *, first_request: bool | None = None) -> RollerSourceDecision:
        if action == "result":
            if type(first_request) is not bool:
                raise ValueError("psm-roller-first-request-required")
        elif first_request is not None:
            raise ValueError("psm-roller-first-request-not-applicable")
        reply = self._codec.decode_positive_reply(action, payload)
        if action in ("start", "stop"):
            # Start: m_UKN_XNS40DFJ41K35C81D8BB compares RoutineStarted /
            # RoutineRunning. Stop: m_UKN_XNS40DFJ41E85C81D8BB compares both
            # RoutineStoppedSuccessful strings. Each is exactly codes 1 and 2
            # in its own fully loaded source response table.
            return RollerSourceDecision(reply, reply.status_code not in (1, 2), None)
        # m_UKN_X7S40DFJ41IT5C81D8BB: active always selects step 1. Completed
        # selects step 2 only after the initial query. Other valid statuses
        # select 3 after the initial query and 4 on the initial query.
        if reply.status_code == 1:
            step = 1
        elif first_request:
            step = 4
        elif reply.status_code == 2:
            step = 2
        else:
            step = 3
        return RollerSourceDecision(reply, None, step)
