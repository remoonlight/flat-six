"""Source PSM request-parameter preparation from explicit table snapshots.

Only the first row's original text is consumed, as in this CTS. These snapshots
model table/holder/text getters; no GUI, callbacks, diagnostic client or vehicle
operation runs. Selecting text is not vehicle or service qualification.
"""
from __future__ import annotations

from dataclasses import dataclass

from .piwis_compilation import inspect_compilation
from .piwis_psm_flow import inspect_psm_flow
from .piwis_psm_roller import PsmRollerSourceEvaluator

_CLEAR = frozenset(("UKN_X7S40DFJ4135C81D8BB", "UKN_XNS40DFJ41B65C81D8BB"))
_PREPARE = "UKN_X7S40DFJ41715C81D8BB"
_METHODS = {
    "UKN_X7S40DFJ4135C81D8BB": "b4ff6d9d6b0dc007a766e835011afc6235c29dc8215b29f4bd68ae3f66634e27",
    "UKN_XNS40DFJ41B65C81D8BB": "b4ff6d9d6b0dc007a766e835011afc6235c29dc8215b29f4bd68ae3f66634e27",
    _PREPARE: "931f8b34b198dc2b391bcfcecf5a4d0719d09f522cafec8d10d018b37f3c2cd4",
}


@dataclass(frozen=True)
class PsmSourceSelectionValue:
    origin_text: str | None
    screen_value_present: bool = True

    def __post_init__(self):
        if ((self.origin_text is not None and type(self.origin_text) is not str)
                or type(self.screen_value_present) is not bool):
            raise ValueError("psm-parameter-selection-value")


@dataclass(frozen=True)
class PsmSourceSelectionTable:
    rows: tuple[object, ...]

    def __post_init__(self):
        if type(self.rows) is not tuple:
            raise ValueError("psm-parameter-table-rows")


def _current_selection(table):
    # Table preparation and presentation retain the same mutable holders.
    # Project only at the point of reading; do not replace the shared table
    # with a detached selection snapshot in the workflow's state.
    from .piwis_psm_table import PsmSourceRequestTable
    return table.selection_snapshot() if type(table) is PsmSourceRequestTable else table


class PsmRollerSourceParameters:
    def __init__(self, workflow: bytes, node_runtime: bytes):
        model = inspect_psm_flow(workflow, node_runtime)
        methods = {m["name"]: m for m in inspect_compilation(workflow)["classes"][0]["class"]["methods"]}
        nodes = {n["oid"]: n for n in model["model"]["nodes"]}
        for oid, digest in _METHODS.items():
            node = nodes.get(oid)
            body = methods.get(node["methodName"]) if node else None
            if node is None or node["nodeType"] != 12 or body is None or body["codeSha256"] != digest:
                raise ValueError("psm-parameter-source-binding")

    @property
    def node_ids(self):
        return tuple(_METHODS)

    def apply(self, node_oid: str, fields: dict[str, object]) -> dict[str, object]:
        if type(node_oid) is not str or node_oid not in _METHODS:
            raise ValueError("psm-parameter-node-unsupported")
        if type(fields) is not dict or any(type(key) is not str for key in fields):
            raise ValueError("psm-parameter-state-type")
        state = dict(fields)
        if node_oid in _CLEAR:
            state["requestParametersList"] = []
            return state
        if ("dataModel" not in fields or "requestParametersList" not in fields
                or type(fields.get("hasError")) is not bool or "strCtsName" not in fields
                or fields["strCtsName"] is not None and type(fields["strCtsName"]) is not str
                or fields["requestParametersList"] is not None and type(fields["requestParametersList"]) is not list):
            raise ValueError("psm-parameter-state-incomplete")
        try:
            table = _current_selection(fields["dataModel"])
        except ValueError:
            state["hasError"] = True
            return state
        # The source catches Exception and sets hasError. Assignment of the
        # new list occurs only after the size/first-row/text reads all succeed.
        # Existing error flags remain true after later successful preparation.
        if type(table) is not PsmSourceSelectionTable:
            state["hasError"] = True
            return state
        values = []
        if table.rows:
            first = table.rows[0]
            if type(first) is not PsmSourceSelectionValue or not first.screen_value_present:
                state["hasError"] = True
                return state
            values.append(first.origin_text)
        state["requestParametersList"] = values
        return state

    def encode_prepared_start(self, fields: dict[str, object], *, evaluator: PsmRollerSourceEvaluator) -> bytes:
        """Encode a current, error-free selection offline; never send it.

        Source preparation preserves old parameters after a failed table read.
        Those parameters cannot be reused merely because they contain valid
        mode text. Check both the error state and current first-row selection.
        Vehicle/session/transport qualification remains outside this codec.
        """
        if (type(fields) is not dict or any(type(key) is not str for key in fields)
                or fields.get("hasError") is not False):
            raise ValueError("psm-parameter-preparation-unconfirmed")
        values = fields.get("requestParametersList")
        try:
            table = _current_selection(fields.get("dataModel"))
        except ValueError as error:
            raise ValueError("psm-parameter-current-selection-unmatched") from error
        if (type(values) is not list or len(values) != 1 or type(values[0]) is not str
                or type(table) is not PsmSourceSelectionTable or not table.rows
                or type(table.rows[0]) is not PsmSourceSelectionValue or not table.rows[0].screen_value_present
                or table.rows[0].origin_text != values[0]):
            raise ValueError("psm-parameter-current-selection-unmatched")
        if type(evaluator) is not PsmRollerSourceEvaluator:
            raise ValueError("psm-parameter-source-evaluator-required")
        return evaluator.encode_start_selection(values[0])
