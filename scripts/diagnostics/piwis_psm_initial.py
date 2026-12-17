"""Initialize PSM's own source fields with explicit external-object bindings.

This executes no framework, context, UI, script or vehicle operation. Opaque
Java Object allocations are represented by fresh Python objects; ButtonState
only models its source selected flag. External factories remain a caller-owned
boundary. A returned state is not a qualified vehicle/procedure context.
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass
from io import BytesIO
from zipfile import ZipFile

from .piwis_compilation import inspect_compilation
from .piwis_java import inspect_class
from .piwis_psm_flow import MAIN_CLASS, inspect_psm_flow

CORE_RUNTIME_SHA256 = "5459cb79a272caa6b979dd81179e32c462da8e172d5f6fb6fde579dc983f7d2d"
_BUTTON = "de/dsa/rcp/plugins/scripting/core/datatypes/types/ButtonState"
_BASE = "de/dsa/rcp/plugins/ts/rtengine/core/GenericRuntimeModel"
_OWNER = MAIN_CLASS.replace(".", "/")
_CTOR = "(Lde/dsa/rcp/plugins/ts/rt/RuntimeModelClassLoader;Lde/dsa/rcp/plugins/ts/rtengine/core/TSModelDescription;)V"
_THIS = object()
_FACTORIES = {"newInstanceString", "newInstanceStringArray", "newInstanceObject", "newInstanceButtonState",
              "newInstanceExternalDatatype"}


@dataclass(eq=False)
class PsmSourceButtonState:
    selected: bool = False


@dataclass(frozen=True)
class _Value:
    factory: str
    arguments: tuple
    cast: str | None = None


@dataclass(frozen=True)
class _Assignment:
    name: str
    descriptor: str
    value: int | _Value


def _compile_assignments(method, fields):
    if method.get("access", 0) & 8 or method.get("exceptionHandlers") or method["descriptor"] != "()V":
        raise ValueError("psm-initial-method")
    stack, assignments, seen = [], [], set()

    def pop():
        if not stack:
            raise ValueError("psm-initial-stack")
        return stack.pop()

    for index, ins in enumerate(method["instructions"]):
        op = ins["opcode"]
        if op == 42:
            stack.append(_THIS)
        elif op == 1:
            stack.append(None)
        elif 2 <= op <= 8:
            stack.append(op - 3)
        elif op in (18, 19) and "string" in ins:
            stack.append(ins["string"])
        elif op == 182:
            call = ins["call"]; name = call["name"]
            count = 2 if name == "newInstanceExternalDatatype" else 1
            descriptor = "(" + "Ljava/lang/String;" * count + ")Ljava/lang/Object;"
            if name not in _FACTORIES or call["owner"] != _OWNER or call["descriptor"] != descriptor:
                raise ValueError("psm-initial-factory")
            args = tuple(reversed([pop() for _ in range(count)]))
            if pop() is not _THIS or any(v is not None and type(v) is not str for v in args):
                raise ValueError("psm-initial-factory-arguments")
            stack.append(_Value(name, args))
        elif op == 192:
            value = pop()
            if not isinstance(value, _Value) or value.cast is not None:
                raise ValueError("psm-initial-cast")
            stack.append(_Value(value.factory, value.arguments, ins["classReference"]))
        elif op == 181:
            ref = ins["field"]; value = pop()
            if (pop() is not _THIS or ref["owner"] != _OWNER or fields.get(ref["name"]) != ref["descriptor"]
                    or ref["name"] in seen):
                raise ValueError("psm-initial-field")
            descriptor = ref["descriptor"]
            if descriptor in ("Z", "I", "B"):
                if (type(value) is not int or descriptor == "Z" and value not in (0, 1)
                        or descriptor == "B" and not -128 <= value <= 127):
                    raise ValueError("psm-initial-primitive")
            elif not isinstance(value, _Value) or descriptor != (
                    "Ljava/lang/Object;" if value.cast is None else value.cast if value.cast.startswith("[")
                    else "L" + value.cast + ";"):
                raise ValueError("psm-initial-field-cast")
            seen.add(ref["name"])
            assignments.append(_Assignment(ref["name"], descriptor, value))
        elif op == 177:
            if stack or index != len(method["instructions"]) - 1:
                raise ValueError("psm-initial-return")
        else:
            raise ValueError("psm-initial-unsupported-instruction")
    if not method["instructions"] or method["instructions"][-1]["opcode"] != 177:
        raise ValueError("psm-initial-return-missing")
    return tuple(assignments)


class PsmRollerInitialState:
    """Own-field initialization, including JVM defaults and constructor value.

    All sixteen external factory results must be provided explicitly, including
    null results. Supplying maps/lists or opaque references does not qualify
    them as actual framework objects. Parent-constructor and original-element
    bookkeeping are not implemented by this state initializer.
    """

    def __init__(self, workflow: bytes, node_runtime: bytes, core_runtime: bytes):
        inspect_psm_flow(workflow, node_runtime)
        if type(core_runtime) is not bytes or hashlib.sha256(core_runtime).hexdigest() != CORE_RUNTIME_SHA256:
            raise ValueError("psm-initial-core-source-fingerprint")
        cls = inspect_compilation(workflow)["classes"][0]["class"]
        methods = {(m["name"], m["descriptor"]): m for m in cls["methods"]}
        self._fields = {f["name"]: f["descriptor"] for f in cls["fields"] if not f["access"] & 8}
        if len(self._fields) != 99 or any(d not in ("Z", "I", "B") and not d.startswith(("L", "["))
                                          for d in self._fields.values()):
            raise ValueError("psm-initial-field-coverage")
        constructor = methods[("<init>", _CTOR)]
        code = constructor["instructions"]
        if ([i["opcode"] for i in code[:4]] != [42, 43, 44, 183]
                or code[3]["call"] != {"owner": _BASE, "name": "<init>", "descriptor": _CTOR}):
            raise ValueError("psm-initial-constructor-boundary")
        self._constructor = _compile_assignments({**constructor, "descriptor": "()V", "instructions": code[4:]},
                                                self._fields)
        self._initialization = _compile_assignments(methods[("initDataElements_0", "()V")], self._fields)
        if len(self._constructor) != 1 or self._constructor[0].name != "noEntryPlaceholder" or len(self._initialization) != 84:
            raise ValueError("psm-initial-assignment-coverage")
        self._external = tuple(a for a in self._initialization
                               if isinstance(a.value, _Value) and a.value.factory == "newInstanceExternalDatatype")
        if len(self._external) != 16 or any(a.value.arguments != (a.name, None) for a in self._external):
            raise ValueError("psm-initial-external-coverage")
        # These complete source helpers are small but semantically significant:
        # null String -> empty String; String[] -> a fresh empty array; Object
        # and ButtonState -> fresh allocations. The whole workflow is pinned;
        # validate the helper shapes before applying those source semantics.
        shapes = {"newInstanceString": [43, 199, 19, 167, 43, 176],
                  "newInstanceStringArray": [3, 189, 176],
                  "newInstanceObject": [187, 89, 183, 176],
                  "newInstanceButtonState": [187, 89, 183, 176]}
        for name, shape in shapes.items():
            helper = methods[(name, "(Ljava/lang/String;)Ljava/lang/Object;")]
            if helper.get("exceptionHandlers") or [i["opcode"] for i in helper["instructions"]] != shape:
                raise ValueError("psm-initial-helper-source")
        with ZipFile(BytesIO(core_runtime)) as jar:
            button = inspect_class(jar.read(_BUTTON + ".class"))
        init = next(m for m in button["methods"] if m["name"] == "<init>" and m["descriptor"] == "()V")
        if init["codeSha256"] != "50f819a82d967920be31d0e91b63b064dc4f28cb667b00ecd4d54db02f8c7b5f":
            raise ValueError("psm-initial-button-source")

    @property
    def external_fields(self):
        return tuple((a.name, a.descriptor) for a in self._external)

    def initial_fields(self, external_values: dict[str, object]) -> dict[str, object]:
        if (type(external_values) is not dict or any(type(k) is not str for k in external_values)
                or set(external_values) != {a.name for a in self._external}):
            raise ValueError("psm-initial-external-values-required")
        for a in self._external:
            value = external_values[a.name]
            if value is not None and (a.descriptor == "Ljava/util/Map;" and type(value) is not dict
                                      or a.descriptor == "Ljava/util/List;" and type(value) is not list):
                raise ValueError("psm-initial-external-collection-type")
        state = {name: False if kind == "Z" else 0 if kind in ("I", "B") else None
                 for name, kind in self._fields.items()}
        for a in (*self._constructor, *self._initialization):
            value = a.value
            if type(value) is int:
                result = bool(value) if a.descriptor == "Z" else value
            elif value.factory == "newInstanceString":
                result = value.arguments[0] if value.arguments[0] is not None else ""
            elif value.factory == "newInstanceStringArray":
                result = []
            elif value.factory == "newInstanceObject":
                result = object()
            elif value.factory == "newInstanceButtonState":
                result = PsmSourceButtonState()
            else:
                result = external_values[a.name]
            state[a.name] = result
        return state
