"""Source-bound PSM presentation actions and button triggers, without UI I/O.

These snapshots reproduce guide fields and explicit framework-return values.
They do not run Swing, resolve resources/files, enter a session or establish a
safe stop. A selected Exit button and finishFlag are only guide state.
"""
from __future__ import annotations

from dataclasses import dataclass, field

from .piwis_compilation import inspect_compilation
from .piwis_psm_flow import inspect_psm_flow
from .piwis_psm_initial import PsmSourceButtonState
from .piwis_psm_table import PsmSourceRequestTable, PsmSourceTableRow, PsmSourceTableValue

_METHODS = {
    'UKN_X5V40DFJ414S5C81D8BB': 'd1659e7046c9bee0c9adb1883fe4f10f88f126ac1476020c940612971928d0d1',
    'UKN_X5V40DFJ419S5C81D8BB': '68816cb4ccda9de7cf01d968823f3bb6bf9e68d09983ef1c29f1d959632c3bb6',
    'UKN_X6T40DFJ41HB5C81D8BB': 'a1b3ac03203827881e1951171f726995e07b7d213dc98e9b3602b247e372bf46',
    'UKN_X6T40DFJ41MB5C81D8BB': 'aa342c5770d0fc32be430582c906e09082f2ba76438fb0f00c4146e36404d277',
    'UKN_X6U40DFJ413H5C81D8BB': 'a3a12f2c6f5ad86cd69f21b4dc3d7e28b63deeefe371c486288a064abf6d96f2',
    'UKN_X6U40DFJ418J5C81D8BB': 'bb5fb724e476a3ac1543f28fe8e3cf7805f61c543320e740f15b4938fad7289a',
    'UKN_X6U40DFJ41EH5C81D8BB': 'd6f88e127dfddfb01e618f73b30087c75a4606a1c498c0c8c20b119030b3722e',
    'UKN_X6U40DFJ41NK5C81D8BB': '65751516128f2b5304cc9f205d72f61dde1e92df434b54da21d004d07fb98daf',
    'UKN_X7S40DFJ410U5C81D8BB': 'c426c1150516334bba8ac2b139f44e134f4e56b647d533ce31a1be2e31311f85',
    'UKN_XLU40DFJ417Q5C81D8BB': 'f9a9dcb0597d5ba477b68fcd5f79f7268242853e1f565fba3c06f56218b677dc',
    'UKN_XLU40DFJ418M5C81D8BB': '5c9b06485a38b03c9b98b4e1220d06759a1af7bf89fd56c7bd5e228667bf6837',
    'UKN_XLU40DFJ41CQ5C81D8BB': 'a49cce7784c8649c7f854e5fe1bf051c7a05f287e3279cd17fbd359caf47ed22',
    'UKN_XLU40DFJ41PQ5C81D8BB': 'f7059040d24ec5faa590ad982095b8de37865b9c391d5606793c30d72dad060b',
    'UKN_XLU40DFJ41UQ5C81D8BB': 'b27484b0493ce4f9d46a3e8acc190afeb935b23fb653312ccd29281a7f511e38',
    'UKN_XNS40DFJ41595C81D8BB': '5307403639b53140f3971c77fc53bcbae0e46d110d38cce0653d83700a0edf8b',
    'UKN_XNS40DFJ41M85C81D8BB': 'dbf01137a733d41f8c9c7505ceea6a714d93de7e7d2fe0b08222d3636f87785d',
    'UKN_XNS40DFJ41T95C81D8BB': 'e9a1a2d43c5e5d1f03d55ab57ed951b259b815a6e333bd28cabaeaeddb3f751f',
    'UKN_XOR40DFJ411R5C81D8BB': 'd5f7cb5c5a1241ba5a9e6df6d749d63371cdad9d41ba68bb0d001c3d9dd421c5',
    'UKN_XOR40DFJ415S5C81D8BB': '1724ce3952aed1848e4a1acfbd8b8fcf2166620ef841f91ebfdfe13b830d5ae4',
}
_TRIGGERS = {
    "UKN_X5V40DFJ419S5C81D8BB": "f12ActionItem",
    "UKN_X6T40DFJ41MB5C81D8BB": "f8ActionItem",
    "UKN_XLU40DFJ41CQ5C81D8BB": "f11ActionItem",
    "UKN_XLU40DFJ41UQ5C81D8BB": "hasCellChanged",
}


@dataclass(frozen=True)
class PsmSourceText:
    origin_text: str | None

    def __post_init__(self):
        if self.origin_text is not None and type(self.origin_text) is not str:
            raise ValueError("psm-presentation-text")


@dataclass(eq=False)
class PsmSourceActionItem:
    selected: bool = False
    enabled: bool = True
    label: str | None = None
    icon: str | None = None

    def __post_init__(self):
        if (type(self.selected) is not bool or type(self.enabled) is not bool
                or self.label is not None and type(self.label) is not str
                or self.icon is not None and type(self.icon) is not str):
            raise ValueError("psm-presentation-action-item")


@dataclass(eq=False)
class PsmSourcePresentationContext:
    function_items: dict = field(default_factory=dict)
    must_terminate_cts: bool | None = None
    sub_description: str | None = None
    sub_description_icon: str | None = None
    function_bar_resets: int = 0
    description: str | None = None

    def __post_init__(self):
        if (type(self.function_items) is not dict
                or any(type(k) is not str or v is not None and type(v) is not PsmSourceActionItem
                       for k, v in self.function_items.items())
                or self.must_terminate_cts is not None and type(self.must_terminate_cts) is not bool
                or self.sub_description is not None and type(self.sub_description) is not str
                or self.sub_description_icon is not None and type(self.sub_description_icon) is not str
                or type(self.function_bar_resets) is not int or self.function_bar_resets < 0):
            raise ValueError("psm-presentation-context-snapshot")
        if self.description is not None and type(self.description) is not str:
            raise ValueError("psm-presentation-context-description")


class PsmSourcePresentationError(ValueError):
    def __init__(self, message, state):
        super().__init__(message)
        self.state = state


class PsmRollerSourcePresentation:
    def __init__(self, workflow: bytes, node_runtime: bytes):
        model = inspect_psm_flow(workflow, node_runtime)
        methods = {m["name"]: m for m in inspect_compilation(workflow)["classes"][0]["class"]["methods"]}
        nodes = {n["oid"]: n for n in model["model"]["nodes"]}
        for oid, digest in _METHODS.items():
            node = nodes.get(oid)
            body = methods.get(node["methodName"]) if node else None
            if (node is None or node["nodeType"] != (8 if oid in _TRIGGERS else 12)
                    or body is None or body["codeSha256"] != digest):
                raise ValueError("psm-presentation-source-binding")

    @property
    def action_ids(self):
        return tuple(oid for oid in _METHODS if oid not in _TRIGGERS)

    @property
    def trigger_ids(self):
        return tuple(_TRIGGERS)

    @staticmethod
    def _state(fields):
        if type(fields) is not dict or any(type(k) is not str for k in fields):
            raise ValueError("psm-presentation-state-type")
        return dict(fields)

    def evaluate_trigger(self, node_oid, fields):
        if type(node_oid) is not str or node_oid not in _TRIGGERS:
            raise ValueError("psm-presentation-trigger-unsupported")
        state = self._state(fields)
        value = state.get(_TRIGGERS[node_oid])
        expected = PsmSourceButtonState if _TRIGGERS[node_oid] == "hasCellChanged" else PsmSourceActionItem
        if type(value) is not expected or type(value.selected) is not bool:
            raise ValueError("psm-presentation-trigger-button")
        if not value.selected:
            return False  # The source does not read terminate in this branch.
        if expected is PsmSourceActionItem:
            return True
        if type(state.get("terminate")) is not bool:
            raise ValueError("psm-presentation-trigger-termination-state")
        return not state["terminate"]

    def apply(self, node_oid, fields, *, resource_texts=None, platform_files=None):
        """Apply one complete pinned action to explicit source snapshots.

        Resource and platform lookups are provided maps, never inferred text
        or host path joins. Mutable buttons/context retain aliases. On failure
        the exception exposes partial field state; it is never a success token.
        """
        if type(node_oid) is not str or node_oid not in self.action_ids:
            raise ValueError("psm-presentation-action-unsupported")
        state = self._state(fields)

        def fail(message):
            raise PsmSourcePresentationError("psm-presentation-" + message, state)

        def read(name):
            if name not in state:
                fail("field-missing:" + name)
            return state[name]

        def text(name):
            value = read(name)
            if value is not None and type(value) is not str:
                fail("field-text:" + name)
            return value

        def button(name, attribute, value):
            item = read(name)
            if type(item) is not PsmSourceActionItem:
                fail("action-item:" + name)
            setattr(item, attribute, value)

        def context():
            value = read("context")
            if type(value) is not PsmSourcePresentationContext:
                fail("context")
            return value

        def translated(name):
            key = text(name)
            if type(resource_texts) is not dict or key not in resource_texts:
                fail("current-resource-lookup:" + name)
            value = resource_texts[key]
            if value is not None and type(value) is not PsmSourceText:
                fail("resource-text:" + name)
            return value

        def insert_status():
            state["valueAsStringResource"] = text("srcRollenmodus")
            state["statusAsL10nText"] = translated("srcAborted")

        if node_oid == "UKN_X5V40DFJ414S5C81D8BB":
            button("f12ActionItem", "selected", False)
            state["finishFlag"] = True
        elif node_oid == "UKN_X6T40DFJ41HB5C81D8BB":
            button("f8ActionItem", "selected", False)
            for name in ("f8ActionItem", "f11ActionItem", "f12ActionItem"):
                button(name, "enabled", False)
            state.update(liveTableEnable=False, currentSelectedRows=None)
        elif node_oid == "UKN_X6U40DFJ413H5C81D8BB":
            context().must_terminate_cts = False
        elif node_oid == "UKN_X6U40DFJ418J5C81D8BB":
            state["arrErrStrPlaceHolder"] = [""] * 6
            name = text("errorMapFileName")
            key = "/cts-config/" + ("null" if name is None else name)
            if type(platform_files) is not dict or key not in platform_files or type(platform_files[key]) is not str:
                fail("current-platform-file-lookup")
            state["errorMapFileName"] = platform_files[key]
        elif node_oid == "UKN_X6U40DFJ41EH5C81D8BB":
            button("f11ActionItem", "enabled", True)
        elif node_oid == "UKN_X6U40DFJ41NK5C81D8BB":
            ctx = context(); ctx.function_bar_resets += 1
            if type(ctx.function_items) is not dict:
                fail("function-items")
            for key, name in (("F8", "f8ActionItem"), ("F11", "f11ActionItem"), ("F12", "f12ActionItem")):
                # Map.get models the explicit framework return, including null.
                state[name] = ctx.function_items.get(key)
            for name in ("f8ActionItem", "f11ActionItem", "f12ActionItem"):
                button(name, "enabled", False)
            state.update(dataModel=(), currentSelectedRows=None, liveTableEnable=True, multiSelection=False,
                         cellEditor=(None, ("ChangeableTableCellEditor", True), None), columnWidths=(2500, 5500, 2000),
                         columnProperties=["l10nEcuName", "l10nScreenValue", "l10nUnit"],
                         columnRenderers=("ECU_NAME_RENDERER", "NO_CUT", "NO_CUT"),
                         step=1, firstReqRoutine=True, finishFlag=False)
        elif node_oid == "UKN_X7S40DFJ410U5C81D8BB":
            state["firstReqRoutine"] = False
            insert_status()
            button("f8ActionItem", "enabled", False)
            state["bStartInsertData"] = True
        elif node_oid == "UKN_XLU40DFJ417Q5C81D8BB":
            button("f11ActionItem", "selected", False)
        elif node_oid == "UKN_XLU40DFJ418M5C81D8BB":
            button("f12ActionItem", "label", text("rcFinish"))
        elif node_oid == "UKN_XLU40DFJ41PQ5C81D8BB":
            table = read("dataModel")
            if type(table) is not PsmSourceRequestTable or not table.rows:
                fail("first-table-row")
            row = table.rows[0]
            if type(row) is not PsmSourceTableRow or type(row.value) is not PsmSourceTableValue:
                fail("first-table-value")
            value = row.value.screen_value
            if type(value) is not str:
                fail("first-table-origin-text-null")
            if value == text("noEntryPlaceholder"):
                button("f8ActionItem", "enabled", False)
            else:
                button("f8ActionItem", "label", text("srcStart"))
                button("f8ActionItem", "enabled", True)
        elif node_oid == "UKN_XNS40DFJ41595C81D8BB":
            button("f8ActionItem", "enabled", False)
            insert_status()
            state["bStartInsertData"] = True
            state["errorMessage"] = "routineResultError"
            values = read("arrErrStrPlaceHolder")
            if type(values) is not list or len(values) < 2:
                fail("error-placeholders")
            values[1] = text("serviceRollenModusStop")
            state["bActivateErrorHandler"] = True
        elif node_oid == "UKN_XNS40DFJ41M85C81D8BB":
            context().sub_description = text("srcRoutineFinished")
            button("f12ActionItem", "enabled", True)
            state["valueAsStringResource"] = text("srcRollenmodus")
            state["statusAsL10nText"] = translated("srcExecuted")
            state["bStartInsertData"] = True
        elif node_oid == "UKN_XNS40DFJ41T95C81D8BB":
            insert_status()
            button("f8ActionItem", "enabled", False)
            state["bStartInsertData"] = True
        elif node_oid == "UKN_XOR40DFJ411R5C81D8BB":
            state["routineRunning"] = True
            context().sub_description = text("srcAblaufVerlassen")
            button("f8ActionItem", "label", text("srcStop"))
            button("f8ActionItem", "icon", text("strIconStopFileName"))
            button("f8ActionItem", "enabled", True)
            button("f11ActionItem", "enabled", True)
        elif node_oid == "UKN_XOR40DFJ415S5C81D8BB":
            context().sub_description = text("descriptionLoadText11015")
            context().sub_description_icon = None
            state.update(firstReqRoutine=False, hasError=False)
            button("f8ActionItem", "enabled", False)
            button("f11ActionItem", "enabled", True)
            button("f12ActionItem", "enabled", False)
        else:
            fail("action-body-missing")
        return state
