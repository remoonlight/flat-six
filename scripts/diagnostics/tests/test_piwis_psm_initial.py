import hashlib
from io import BytesIO
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from scripts.diagnostics import piwis_psm_initial as source


def assign(name, descriptor, *, factory=None, arguments=(None,), value=0):
    field = {"owner": source._OWNER, "name": name, "descriptor": descriptor}
    code = [{"opcode": 42}]
    if factory:
        code += [{"opcode": 42}]
        code += [{"opcode": 1} if v is None else {"opcode": 18, "string": v} for v in arguments]
        code += [{"opcode": 182, "call": {"owner": source._OWNER, "name": factory,
                  "descriptor": "(" + "Ljava/lang/String;" * len(arguments) + ")Ljava/lang/Object;"}}]
        if descriptor != "Ljava/lang/Object;":
            code += [{"opcode": 192, "classReference": descriptor if descriptor.startswith("[") else descriptor[1:-1]}]
    else:
        code += [{"opcode": value + 3}]
    return code + [{"opcode": 181, "field": field}]


def fixture():
    fields = [{"name": "noEntryPlaceholder", "descriptor": "Ljava/lang/String;", "access": 17}]
    code = []
    def add(name, descriptor, **kwargs):
        fields.append({"name": name, "descriptor": descriptor, "access": 1})
        code.extend(assign(name, descriptor, **kwargs))
    for n in range(16):
        desc = "Ljava/util/List;" if n < 4 else "Ljava/util/Map;" if n < 6 else "Lfixture/Opaque;"
        add("external" + str(n), desc, factory="newInstanceExternalDatatype", arguments=("external" + str(n), None))
    for n in range(41):
        add("string" + str(n), "Ljava/lang/String;", factory="newInstanceString", arguments=(None if n % 2 else "literal",))
    for n in range(16):
        add("object" + str(n), "Ljava/lang/Object;", factory="newInstanceObject")
    for n in range(4):
        add("array" + str(n), "[Ljava/lang/String;", factory="newInstanceStringArray")
    for n in range(2):
        add("button" + str(n), "L" + source._BUTTON + ";", factory="newInstanceButtonState")
    for n in range(4):
        add("boolean" + str(n), "Z")
    add("selectedComboBox", "B", value=-1)
    for n in range(14):
        fields.append({"name": "default" + str(n), "descriptor": "Z" if n % 2 else "I", "access": 1})
    ctor = [{"opcode": 42}, {"opcode": 43}, {"opcode": 44}, {"opcode": 183,
             "call": {"owner": source._BASE, "name": "<init>", "descriptor": source._CTOR}}]
    ctor += assign("noEntryPlaceholder", "Ljava/lang/String;", factory="newInstanceString", arguments=("---",))
    def method(name, descriptor, instructions):
        return {"name": name, "descriptor": descriptor, "access": 1, "exceptionHandlers": [], "instructions": instructions}
    methods = [method("<init>", source._CTOR, ctor + [{"opcode": 177}]),
               method("initDataElements_0", "()V", code + [{"opcode": 177}])]
    for name, ops in {"newInstanceString": [43, 199, 19, 167, 43, 176],
                      "newInstanceStringArray": [3, 189, 176], "newInstanceObject": [187, 89, 183, 176],
                      "newInstanceButtonState": [187, 89, 183, 176]}.items():
        methods.append(method(name, "(Ljava/lang/String;)Ljava/lang/Object;", [{"opcode": op} for op in ops]))
    button = {"methods": [{"name": "<init>", "descriptor": "()V",
                           "codeSha256": "50f819a82d967920be31d0e91b63b064dc4f28cb667b00ecd4d54db02f8c7b5f"}]}
    return {"classes": [{"class": {"fields": fields, "methods": methods}}]}, button


class PiwisPsmInitialTests(unittest.TestCase):
    def reader(self, change=None):
        data, button = fixture()
        if change:
            change(data)
        memory = BytesIO()
        with ZipFile(memory, "w") as archive:
            archive.writestr(source._BUTTON + ".class", b"synthetic button class")
        core = memory.getvalue()
        with patch.object(source, "inspect_psm_flow"), patch.object(source, "inspect_compilation", return_value=data), \
                patch.object(source, "inspect_class", return_value=button), \
                patch.object(source, "CORE_RUNTIME_SHA256", hashlib.sha256(core).hexdigest()):
            return source.PsmRollerInitialState(b"synthetic flow", b"synthetic runtime", core)

    def bindings(self, reader):
        return {name: [] if descriptor == "Ljava/util/List;" else {} if descriptor == "Ljava/util/Map;" else object()
                for name, descriptor in reader.external_fields}

    def test_defaults_constructor_values_and_all_initial_assignments_are_present(self):
        reader = self.reader(); state = reader.initial_fields({k: None for k, _ in reader.external_fields})
        self.assertEqual(len(state), 99)
        self.assertEqual(state["noEntryPlaceholder"], "---")
        self.assertEqual(state["selectedComboBox"], -1)
        self.assertIs(state["default1"], False)
        self.assertEqual(state["default0"], 0)
        self.assertEqual((state["string0"], state["string1"]), ("literal", ""))
        self.assertIsNone(state["external0"])
        self.assertFalse(state["button0"].selected)

    def test_new_session_has_fresh_objects_buttons_and_arrays(self):
        reader = self.reader(); bindings = self.bindings(reader)
        first, second = reader.initial_fields(bindings), reader.initial_fields(bindings)
        created = [s[k] for s in (first, second) for k in s if k.startswith(("array", "object", "button"))]
        self.assertEqual(len(created), len({id(v) for v in created}))
        first["array0"].append("old")
        first["button0"].selected = True
        self.assertEqual(second["array0"], [])
        self.assertFalse(second["button0"].selected)

    def test_external_references_and_aliases_are_preserved_without_callbacks(self):
        reader = self.reader(); bindings = self.bindings(reader); shared_list, shared_map = [], {}
        for name, descriptor in reader.external_fields:
            if descriptor == "Ljava/util/List;": bindings[name] = shared_list
            elif descriptor == "Ljava/util/Map;": bindings[name] = shared_map
        before = dict(bindings); state = reader.initial_fields(bindings)
        self.assertEqual(bindings, before)
        for name in bindings:
            self.assertIs(state[name], bindings[name])
        state.clear()
        self.assertEqual(len(reader.initial_fields(bindings)), 99)

    def test_missing_extra_nonstring_or_custom_bindings_do_not_create_a_partial_state(self):
        reader = self.reader(); bindings = self.bindings(reader)
        class Custom(dict): pass
        for bad in (None, [], Custom(bindings), {**bindings, "extra": None}, {k: v for k, v in bindings.items() if k != "external0"},
                    {**bindings, 1: None}):
            with self.subTest(kind=type(bad)), self.assertRaisesRegex(ValueError, "external-values"):
                reader.initial_fields(bad)

    def test_incompatible_collection_bindings_are_rejected_without_input_mutation(self):
        reader = self.reader(); bindings = self.bindings(reader)
        for name, descriptor in reader.external_fields:
            if descriptor not in ("Ljava/util/List;", "Ljava/util/Map;"): continue
            wrong = {**bindings, name: 42}; before = dict(wrong)
            with self.subTest(name=name), self.assertRaisesRegex(ValueError, "collection-type"):
                reader.initial_fields(wrong)
            self.assertEqual(wrong, before)

    def test_unknown_initializer_calls_and_duplicate_fields_are_rejected(self):
        def unknown(data):
            method = data["classes"][0]["class"]["methods"][1]
            call = next(i["call"] for i in method["instructions"] if "call" in i)
            call["name"] = "executeVehicleOperation"
        with self.assertRaisesRegex(ValueError, "factory"):
            self.reader(unknown)
        def duplicate(data):
            method = data["classes"][0]["class"]["methods"][1]
            method["instructions"][-1:-1] = assign("boolean0", "Z")
        with self.assertRaisesRegex(ValueError, "field"):
            self.reader(duplicate)

    def test_factory_or_constructor_drift_is_not_accepted(self):
        for change in (lambda d: d["classes"][0]["class"]["methods"][0]["instructions"][3]["call"].update(owner="foreign/Base"),
                       lambda d: d["classes"][0]["class"]["methods"][2]["instructions"].append({"opcode": 177})):
            with self.assertRaises(ValueError):
                self.reader(change)

    def test_changed_core_is_rejected_before_button_class_read(self):
        with patch.object(source, "inspect_psm_flow"), patch.object(source, "inspect_class") as decode, \
                self.assertRaisesRegex(ValueError, "core-source-fingerprint"):
            source.PsmRollerInitialState(b"flow", b"runtime", b"changed core")
        decode.assert_not_called()


if __name__ == "__main__":
    unittest.main()
