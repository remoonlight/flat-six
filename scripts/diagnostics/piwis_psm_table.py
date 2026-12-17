"""The retained PSM guide's request-table preparation, without MCD or UI I/O.

DB parameters and table rows are explicit snapshots. These two actions retain
the source's ordering, first-match rule and mixed value/parameter list. Mutable
snapshots deliberately preserve aliases and partial changes when an uncaught
source operation fails. They do not establish an editable vehicle parameter.
"""
from __future__ import annotations

from dataclasses import dataclass

from .piwis_compilation import inspect_compilation
from .piwis_psm_flow import inspect_psm_flow
from .piwis_psm_parameters import PsmSourceSelectionTable, PsmSourceSelectionValue

_INITIALIZE = "UKN_X8R40DFJ416M5C81D8BB"
_BIND = "UKN_X8R40DFJ412N5C81D8BB"
_METHODS = {
    _INITIALIZE: "fc49ae8b08d54c5d922d01f7bdfcc1ccca478023a11dd43738a0e013b53d83df",
    _BIND: "fc29cdaa7695ff3999d7fde3e36c1d77fd9ee28338f56a01f1ef09e5aa2c7575",
}


class PsmSourceTableActionError(ValueError):
    """An uncaught source-action failure with its partial snapshot state."""

    def __init__(self, message: str, state: dict):
        super().__init__(message)
        self.state = state


@dataclass(frozen=True, eq=False)
class PsmSourceDBParameter:
    short_name: str | None

    def __post_init__(self):
        if self.short_name is not None and type(self.short_name) is not str:
            raise ValueError("psm-table-parameter-name")


@dataclass(eq=False)
class PsmSourceTableValue:
    short_name: str | None
    screen_value: str | None
    display_text: str = ""

    def __post_init__(self):
        if (self.short_name is not None and type(self.short_name) is not str
                or self.screen_value is not None and type(self.screen_value) is not str
                or type(self.display_text) is not str):
            raise ValueError("psm-table-value")


@dataclass(eq=False)
class PsmSourceTableRow:
    value: PsmSourceTableValue | None
    request_parameter: PsmSourceDBParameter | None = None
    evaluate_writeable: bool = True

    def __post_init__(self):
        if (self.value is not None and type(self.value) is not PsmSourceTableValue
                or self.request_parameter is not None and type(self.request_parameter) is not PsmSourceDBParameter
                or type(self.evaluate_writeable) is not bool):
            raise ValueError("psm-table-row")


@dataclass(frozen=True)
class PsmSourceRequestTable:
    rows: tuple[object, ...]

    def __post_init__(self):
        if type(self.rows) is not tuple:
            raise ValueError("psm-table-rows")

    def selection_snapshot(self) -> PsmSourceSelectionTable:
        # The preparation action reads only the first row. Leave unused later
        # rows opaque, even if their mutable snapshots contain malformed data.
        if not self.rows:
            return PsmSourceSelectionTable(())
        row = self.rows[0]
        first = (PsmSourceSelectionValue(row.value.screen_value)
                 if type(row) is PsmSourceTableRow and type(row.value) is PsmSourceTableValue else row)
        return PsmSourceSelectionTable((first, *self.rows[1:]))


class PsmRollerSourceTable:
    def __init__(self, workflow: bytes, node_runtime: bytes):
        model = inspect_psm_flow(workflow, node_runtime)
        methods = {m["name"]: m for m in inspect_compilation(workflow)["classes"][0]["class"]["methods"]}
        nodes = {n["oid"]: n for n in model["model"]["nodes"]}
        for oid, digest in _METHODS.items():
            node = nodes.get(oid)
            body = methods.get(node["methodName"]) if node else None
            if node is None or node["nodeType"] != 12 or body is None or body["codeSha256"] != digest:
                raise ValueError("psm-table-source-binding")

    @property
    def node_ids(self):
        return tuple(_METHODS)

    def apply(self, node_oid: str, fields: dict, *, request_parameters: tuple) -> dict:
        """Apply an action to an explicit current source parameter lookup.

        The caller supplies ParameterHelper's result; the native DB lookup is
        not executed. The source has no local catch here. Null parameter slots
        are skipped; a bad non-null slot or accessed row raises. Binding adds
        the original DBParameter before scanning rows and changes only the
        first matching holder. An exception therefore need not undo changes.
        """
        if type(node_oid) is not str or node_oid not in _METHODS:
            raise ValueError("psm-table-node-unsupported")
        if type(fields) is not dict or any(type(k) is not str for k in fields):
            raise ValueError("psm-table-state-type")
        if type(request_parameters) is not tuple:
            raise ValueError("psm-table-current-parameter-lookup-required")
        state = dict(fields)

        def fail(message):
            raise PsmSourceTableActionError(message, state)

        if node_oid == _INITIALIZE:
            placeholder = state.get("noEntryPlaceholder")
            if "noEntryPlaceholder" not in state or placeholder is not None and type(placeholder) is not str:
                raise ValueError("psm-table-placeholder")
            state["valueObjectsList"] = []
            for parameter in request_parameters:
                if parameter is None:
                    continue
                if type(parameter) is not PsmSourceDBParameter:
                    fail("psm-table-parameter-cast")
                state["valueObjectsList"].append(PsmSourceTableValue(parameter.short_name, placeholder))
            return state
        table, values = state.get("dataModel"), state.get("valueObjectsList")
        if type(table) is not PsmSourceRequestTable:
            fail("psm-table-data-model-cast")
        for parameter in request_parameters:
            if parameter is None:
                continue
            if type(parameter) is not PsmSourceDBParameter:
                fail("psm-table-parameter-cast")
            if type(values) is not list:
                fail("psm-table-values-list")
            values.append(parameter)
            for row in table.rows:
                if type(row) is not PsmSourceTableRow:
                    fail("psm-table-holder-cast")
                if parameter.short_name is None or type(row.value) is not PsmSourceTableValue:
                    fail("psm-table-name-or-value-null")
                if parameter.short_name == row.value.short_name:
                    row.request_parameter = parameter
                    row.evaluate_writeable = False
                    break
        return state
