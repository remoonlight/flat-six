import unittest
from unittest.mock import patch

from scripts.diagnostics import piwis_psm_flow as source

from scripts.diagnostics.piwis_psm_flow import (
    NODE_PACKAGE, _CONSTRUCTORS, _STR, _literal_array, inspect_psm_flow,
)


def integer(value):
    return {"opcode": 16, "number": value}


def literal(value):
    return {"opcode": 1} if value is None else integer(value) if type(value) is int else {"opcode": 18, "string": value}


def array(kind, length):
    return [integer(length), {"opcode": 189, "classReference": kind}]


def method(code, kind="java/lang/String"):
    component = kind if kind.startswith("[") else "L" + kind + ";"
    return {"access": 9, "descriptor": "()[" + component, "exceptionHandlers": [],
            "instructions": [{"pc": n, **item} for n, item in enumerate(code)]}


def constructor(name="MNodeDescription", values=None):
    fields = _CONSTRUCTORS[name]
    if values is None:
        values = [12, "Reset Selected", "UKN_RESET", "UKN_END", 0, -1, -1, 0,
                  "m_UKN_RESET", "UKN_ROOT", 0, 0, 0, None]
        values += [0] if name.endswith(("DecisionCondition", "Jump")) else []
        values += ["controlName"] if name.endswith(("Screen", "Erase")) else []
    owner = NODE_PACKAGE + name
    return [{"opcode": 187, "classReference": owner}, {"opcode": 89},
            *(literal(v) for v in values), {"opcode": 183, "call": {"owner": owner, "name": "<init>",
                "descriptor": "(" + "".join(t for _, t in fields) + ")V"}}]


class PiwisPsmFlowTests(unittest.TestCase):
    def test_constructor_arguments_keep_ids_flags_and_next_edge_separate(self):
        for name in _CONSTRUCTORS:
            code = array(NODE_PACKAGE + "MNodeDescription", 1) + [
                {"opcode": 89}, integer(0), *constructor(name), {"opcode": 83}, {"opcode": 176}]
            result = _literal_array(method(code, NODE_PACKAGE + "MNodeDescription"))
            node = result["values"][0]
            self.assertEqual((node["oid"], node["oidNext"], node["structuralRootOID"]),
                             ("UKN_RESET", "UKN_END", "UKN_ROOT"))
            self.assertEqual(node["decisionType"], -1)
            self.assertIs(node["shouldStartAsynchronously"], False)
            self.assertIsNone(node["parentNodeOID"])
            self.assertEqual(result["defaultNullSlots"], [])
            self.assertEqual(node["nodeClass"], NODE_PACKAGE + name)

    def test_sparse_tables_keep_original_indexes_and_jvm_default_nulls(self):
        code = array("java/lang/String", 137) + [
            {"opcode": 89}, integer(75), literal("UKN_SCOPE"), {"opcode": 83}, {"opcode": 176}]
        result = _literal_array(method(code))
        self.assertEqual(len(result["values"]), 137)
        self.assertEqual(result["values"][75], "UKN_SCOPE")
        self.assertIsNone(result["values"][0])
        self.assertEqual(result["defaultNullSlots"], [[n] for n in range(137) if n != 75])

    def test_nested_decision_order_is_preserved_without_interpreting_truth(self):
        code = array("[Ljava/lang/String;", 1) + [{"opcode": 89}, integer(0)]
        code += array("java/lang/String", 3)
        for index, value in enumerate(("UKN_DECISION", "UKN_BRANCH_2", "UKN_BRANCH_1")):
            code += [{"opcode": 89}, integer(index), literal(value), {"opcode": 83}]
        code += [{"opcode": 83}, {"opcode": 176}]
        result = _literal_array(method(code, "[Ljava/lang/String;"))
        self.assertEqual(result["values"], [["UKN_DECISION", "UKN_BRANCH_2", "UKN_BRANCH_1"]])

    def test_end_factory_maps_all_three_arguments_without_executing_it(self):
        owner = NODE_PACKAGE + "EndNodeDescriptionRe"
        code = array(NODE_PACKAGE + "IEndNodeDescription", 3) + [
            {"opcode": 89}, integer(1), literal("UKN_END"), literal(None), literal("SRs_123"),
            {"opcode": 184, "call": {"owner": owner, "name": "from", "descriptor": "(" + _STR * 3 + ")L" + owner + ";"}},
            {"opcode": 83}, {"opcode": 176}]
        result = _literal_array(method(code, NODE_PACKAGE + "IEndNodeDescription"))
        self.assertEqual(result["values"][1]["endNodeOID"], "UKN_END")
        self.assertIsNone(result["values"][1]["parmName"])
        self.assertEqual(result["values"][1]["stringResourceOID"], "SRs_123")
        self.assertEqual(result["defaultNullSlots"], [[0], [2]])

    def test_unsupported_calls_and_control_flow_are_rejected(self):
        for ins in ({"opcode": 184, "call": {"owner": "java/lang/Runtime", "name": "getRuntime", "descriptor": "()Ljava/lang/Runtime;"}},
                    {"opcode": 167}, {"opcode": 182}, {"opcode": 178}, {"opcode": 54}):
            with self.subTest(opcode=ins["opcode"]), self.assertRaises(ValueError):
                _literal_array(method(array("java/lang/String", 0) + [ins, {"opcode": 176}]))

    def test_duplicate_out_of_range_and_wrong_type_stores_are_rejected(self):
        first = [{"opcode": 89}, integer(0), literal("first"), {"opcode": 83}]
        for tail in ([{"opcode": 89}, integer(0), literal("overwritten"), {"opcode": 83}],
                     [{"opcode": 89}, integer(1), literal("outside"), {"opcode": 83}],
                     [{"opcode": 89}, integer(-1), literal("outside"), {"opcode": 83}],
                     [{"opcode": 89}, integer(0), integer(5), {"opcode": 83}]):
            with self.subTest(tail=tail), self.assertRaises(ValueError):
                _literal_array(method(array("java/lang/String", 1) + first + tail + [{"opcode": 176}]))

    def test_nonstatic_handlers_wrong_return_and_extra_code_are_rejected(self):
        base = method(array("java/lang/String", 0) + [{"opcode": 176}])
        for changed in ({**base, "access": 1}, {**base, "exceptionHandlers": [{"handlerPc": 0}]},
                        {**base, "descriptor": "()[Ljava/lang/Object;"},
                        {**base, "instructions": base["instructions"] + [{"pc": 3, "opcode": 0}]}):
            with self.subTest(changed=changed), self.assertRaises(ValueError):
                _literal_array(changed)

    def test_unconstructed_objects_and_mismatched_constructor_are_rejected(self):
        owner = NODE_PACKAGE + "MNodeDescription"
        code = array(owner, 1) + [{"opcode": 89}, integer(0), {"opcode": 187, "classReference": owner},
                                {"opcode": 83}, {"opcode": 176}]
        with self.assertRaisesRegex(ValueError, "uninitialized"):
            _literal_array(method(code, owner))
        wrong = constructor()
        wrong[-1]["call"]["descriptor"] = "()V"
        with self.assertRaisesRegex(ValueError, "constructor-unsupported"):
            _literal_array(method(array(owner, 1) + [{"opcode": 89}, integer(0), *wrong, {"opcode": 83}, {"opcode": 176}], owner))

    def test_boolean_type_and_allocation_limits_are_checked(self):
        values = [0, "label", "UKN_A", None, 2, 0, 0, 0, None, None, 0, 0, 0, None]
        owner = NODE_PACKAGE + "MNodeDescription"
        with self.assertRaisesRegex(ValueError, "integer-argument"):
            _literal_array(method(array(owner, 1) + [{"opcode": 89}, integer(0), *constructor(values=values), {"opcode": 83}, {"opcode": 176}], owner))
        for size in (-1, 4097):
            with self.subTest(size=size), self.assertRaisesRegex(ValueError, "array-type-or-size"):
                _literal_array(method(array("java/lang/String", size) + [{"opcode": 176}]))

    def test_stack_underflow_and_non_array_return_are_rejected(self):
        for code in ([{"opcode": 89}], [literal("not an array"), {"opcode": 176}],
                     array("java/lang/String", 0)):
            with self.subTest(code=code), self.assertRaises(ValueError):
                _literal_array(method(code))

    def test_source_fingerprints_are_required_before_parsing(self):
        for raw, runtime in ((b"", b""), (b"not a CTS", b"jar"), (None, b""), (b"", None)):
            with self.subTest(raw=raw), self.assertRaisesRegex(ValueError, "fingerprint"):
                inspect_psm_flow(raw, runtime)


class PiwisPsmConditionTests(unittest.TestCase):
    def model(self):
        # Synthetic graph edges; original predicates are checked against the
        # retained JVM separately. No test graph grants execution qualification.
        ids = list(source._CONDITION_RULES)
        return {"unresolvedNodeReferences": [], "model": {
            "nodes": [{"oid": "UKN_SYNTHETIC_DECISION", "nodeType": 2}]
            + [{"oid": oid, "nodeType": 3, "oidNext": "UKN_SYNTHETIC_NEXT_" + str(i)}
               for i, oid in enumerate(ids)],
            "decisionNodeSequences": [["UKN_SYNTHETIC_DECISION", *ids]],
        }}

    def reader(self, model=None):
        with patch.object(source, "inspect_psm_flow", return_value=model or self.model()):
            return source.PsmRollerSourceConditions(b"synthetic flow", b"synthetic runtime")

    def test_query_failure_branches_distinguish_initial_from_later_failure(self):
        reader = self.reader()
        no_error, later_error, first_error = ("UKN_XOR40DFJ41PS5C81D8BB",
                                            "UKN_X7S40DFJ41UT5C81D8BB", "UKN_XOR40DFJ41LS5C81D8BB")
        for error, first, expected in ((False, False, (True, False, False)),
                                       (False, True, (True, False, False)),
                                       (True, False, (False, True, False)),
                                       (True, True, (False, False, True))):
            fields = {"hasError": error, "firstReqRoutine": first}
            self.assertEqual(tuple(reader.evaluate_condition(oid, fields)
                                   for oid in (no_error, later_error, first_error)), expected)

    def test_result_steps_do_not_invent_a_branch_for_other_signed_int_values(self):
        reader = self.reader()
        ids = ("UKN_XOR40DFJ41VQ5C81D8BB", "UKN_XOR40DFJ41ER5C81D8BB", "UKN_XOR40DFJ41FQ5C81D8BB")
        for step in (-(2 ** 31), -1, 0, 1, 2, 3, 4, 5, 2 ** 31 - 1):
            values = tuple(reader.evaluate_condition(oid, {"step": step}) for oid in ids)
            self.assertEqual(values, tuple(step == expected for expected in (1, 2, 3)))
            self.assertEqual(reader.evaluate_condition("UKN_XOR40DFJ412S5C81D8BB", {"step": step}), step == 4)
            self.assertEqual(reader.evaluate_condition("UKN_XOR40DFJ41VR5C81D8BB", {"step": step}), step != 4)

    def test_termination_preserves_source_short_circuit_and_requires_known_context(self):
        reader = self.reader(); oid = "UKN_X6U40DFJ411H5C81D8BB"
        self.assertTrue(reader.evaluate_condition(oid, {"terminate": True}))
        for flag in (False, True):
            self.assertIs(reader.evaluate_condition(oid, {"terminate": False}, must_terminate_cts=flag), flag)
        with self.assertRaisesRegex(ValueError, "context-missing"):
            reader.evaluate_condition(oid, {"terminate": False})
        # A context flag is not a default for the missing workflow field.
        with self.assertRaisesRegex(ValueError, "state-missing"):
            reader.evaluate_condition(oid, {}, must_terminate_cts=True)

    def test_missing_boolean_is_not_a_success_or_false_default(self):
        reader = self.reader()
        for oid in source._CONDITION_RULES:
            with self.subTest(oid=oid), self.assertRaisesRegex(ValueError, "state-missing"):
                reader.evaluate_condition(oid, {})
        # The original short-circuit does not read firstReqRoutine on no error.
        self.assertFalse(reader.evaluate_condition("UKN_X7S40DFJ41UT5C81D8BB", {"hasError": False}))
        with self.assertRaisesRegex(ValueError, "state-missing:firstReqRoutine"):
            reader.evaluate_condition("UKN_X7S40DFJ41UT5C81D8BB", {"hasError": True})

    def test_input_types_unknown_fields_and_nodes_are_rejected(self):
        reader = self.reader(); oid = "UKN_X6U40DFJ41NJ5C81D8BB"
        for value in (0, 1, None, "false", [], {}):
            with self.subTest(value=value), self.assertRaisesRegex(ValueError, "boolean-type"):
                reader.evaluate_condition(oid, {"hasError": value})
        for fields in (None, [], {"hasError": False, "success": True}):
            with self.assertRaisesRegex(ValueError, "state-fields"):
                reader.evaluate_condition(oid, fields)
        for step in (True, False, 1.0, "1", -(2 ** 31) - 1, 2 ** 31):
            with self.assertRaisesRegex(ValueError, "step-type"):
                reader.evaluate_condition("UKN_XOR40DFJ41VQ5C81D8BB", {"step": step})
        for flag in (0, 1, "true", []):
            with self.assertRaisesRegex(ValueError, "context-type"):
                reader.evaluate_condition(oid, {"hasError": False}, must_terminate_cts=flag)
        for invalid in (None, [], "UKN_UNKNOWN", "m_UKN_X6U40DFJ41NJ5C81D8BB"):
            with self.assertRaisesRegex(ValueError, "node-unknown"):
                reader.evaluate_condition(invalid, {})
            with self.assertRaisesRegex(ValueError, "decision-unknown"):
                reader.evaluate_decision(invalid, {})

    def test_decision_keeps_all_predicates_and_source_order_without_dispatch(self):
        reader = self.reader()
        fields = {key: False for key in source._STATE_BOOLEANS}; fields["step"] = 0
        result = reader.evaluate_decision(reader.decision_ids[0], fields, must_terminate_cts=False)
        self.assertEqual([r["nodeOID"] for r in result], list(source._CONDITION_RULES))
        self.assertEqual([r["nextOID"] for r in result], ["UKN_SYNTHETIC_NEXT_" + str(i) for i in range(27)])
        self.assertTrue(all(type(r["matches"]) is bool for r in result))
        result[0]["nextOID"] = "changed outside"
        self.assertNotEqual(reader.evaluate_decision(reader.decision_ids[0], fields, must_terminate_cts=False)[0]["nextOID"], "changed outside")
        self.assertEqual(fields["step"], 0)

    def test_incomplete_duplicated_or_unresolved_source_graph_is_rejected(self):
        for change in ("missing-condition", "duplicate-condition", "missing-target", "unresolved", "wrong-root", "unknown-branch"):
            model = self.model()
            if change == "missing-condition": model["model"]["nodes"].pop()
            elif change == "duplicate-condition": model["model"]["decisionNodeSequences"][0].append(model["model"]["nodes"][1]["oid"])
            elif change == "missing-target": model["model"]["nodes"][1]["oidNext"] = None
            elif change == "unresolved": model["unresolvedNodeReferences"].append({"field": "oidNext"})
            elif change == "wrong-root": model["model"]["nodes"][0]["nodeType"] = 3
            else: model["model"]["decisionNodeSequences"][0].append("UKN_UNKNOWN")
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.reader(model)

    def test_source_fingerprints_cannot_be_bypassed_by_a_known_condition_id(self):
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceConditions(b"different flow", b"different runtime")

    def test_selection_short_circuits_later_unknown_state_and_keeps_source_priority(self):
        reader = self.reader(); root = reader.decision_ids[0]
        # The first condition only reads routineRunning. evaluate_decision
        # intentionally evaluates all predicates, whereas selection must not.
        selected = reader.select_next_condition(root, {"routineRunning": False})
        self.assertEqual(selected, {"nodeOID": list(source._CONDITION_RULES)[0],
            "nextOID": "UKN_SYNTHETIC_NEXT_0", "index": 0})
        selected["nextOID"] = "caller change"
        self.assertEqual(reader.select_next_condition(root, {"routineRunning": False})["nextOID"],
                         "UKN_SYNTHETIC_NEXT_0")

    def test_selection_starts_after_previous_branch_and_does_not_default_missing_values(self):
        reader = self.reader(); root = reader.decision_ids[0]
        selected = reader.select_next_condition(root, {"finishFlag": True}, after_index=0)
        self.assertEqual(selected["index"], 1)
        with self.assertRaisesRegex(ValueError, "state-missing:finishFlag"):
            reader.select_next_condition(root, {"routineRunning": True})
        self.assertIsNone(reader.select_next_condition(root, {}, after_index=26))

    def test_terminated_manager_does_not_evaluate_state_or_claim_a_branch(self):
        reader = self.reader(); root = reader.decision_ids[0]
        with patch.object(reader, "evaluate_condition", side_effect=AssertionError("must not evaluate")):
            self.assertIsNone(reader.select_next_condition(root, None, manager_terminated=True))
        for options in ({"after_index": True}, {"after_index": -2}, {"after_index": 27},
                        {"manager_terminated": 1}):
            with self.assertRaises(ValueError): reader.select_next_condition(root, {}, **options)

    def test_no_matching_condition_is_a_wait_not_an_invented_fallback(self):
        reader = self.reader(); root = reader.decision_ids[0]
        with patch.object(reader, "evaluate_condition", return_value=False) as evaluate:
            self.assertIsNone(reader.select_next_condition(root, {}))
            self.assertEqual(evaluate.call_count, 27)


class PiwisPsmStateActionTests(unittest.TestCase):
    def ref(self, name, kind, opcode):
        return {"opcode": opcode, "field": {"owner": source.MAIN_CLASS.replace(".", "/"),
                                           "name": name, "descriptor": kind}}

    def parse(self, code, fields):
        return source._literal_state_changes({"access": 1, "descriptor": "(Lmodel/Return;Lmodel/Parameters;)V",
            "exceptionHandlers": [], "instructions": [*code, {"opcode": 177}]}, fields)

    def reader(self, code, fields):
        # Explicit synthetic methods to test validation and data-copy semantics.
        instructions = [*code, {"opcode": 177}]
        nodes = [{"oid": oid, "nodeType": 12, "methodName": "m_" + oid} for oid in source._STATE_ACTION_NODES]
        triggers = [{"oid": oid, "nodeType": 8, "methodName": "m_" + oid} for oid in source._STATE_TRIGGER_NODES]
        setup = [{"oid": oid, "nodeType": 12, "methodName": "m_" + oid} for oid in source._SETUP_NODES]
        fields = {**fields, "testTrigger": "Z"}
        parsed = {"classes": [{"class": {"fields": [{"name": key, "descriptor": kind} for key, kind in fields.items()],
            "methods": [{"name": node["methodName"], "access": 1, "descriptor": "(Lmodel/Return;Lmodel/Parameters;)V",
                         "exceptionHandlers": [], "instructions": instructions} for node in nodes]
            + [{"name": node["methodName"], "access": 1, "descriptor": "(Lmodel/Return;Lmodel/Parameters;)Z",
                "exceptionHandlers": [], "instructions": [{"opcode": 42}, self.ref("testTrigger", "Z", 180),
                                                           {"opcode": 172}]} for node in triggers]
            + [{"name": node["methodName"], "access": 1, "descriptor": "()V", "exceptionHandlers": [],
                "instructions": [{"opcode": 177}]} for node in setup]}}]}
        with patch.object(source, "inspect_psm_flow", return_value={"unresolvedNodeReferences": [], "model": {"nodes": nodes + triggers + setup}}), \
                patch.object(source, "inspect_compilation", return_value=parsed):
            return source.PsmRollerSourceActions(b"synthetic flow", b"synthetic runtime")

    def test_boolean_and_null_assignments_preserve_unmodified_state(self):
        code = [{"opcode": 42}, {"opcode": 3}, self.ref("startSequence", "Z", 181),
                {"opcode": 42}, {"opcode": 3}, self.ref("hasError", "Z", 181),
                {"opcode": 42}, {"opcode": 1}, self.ref("currentSelectedRows", "Ljava/lang/Object;", 181)]
        reader = self.reader(code, {"startSequence": "Z", "hasError": "Z", "currentSelectedRows": "Ljava/lang/Object;"})
        sentinel = object(); old = {"startSequence": True, "hasError": True, "currentSelectedRows": [1], "unrelated": sentinel}
        result = reader.apply_action("UKN_XNS40DFJ41Q55C81D8BB", old)
        self.assertIs(result["startSequence"], False)
        self.assertIs(result["hasError"], False)
        self.assertIsNone(result["currentSelectedRows"])
        self.assertIs(result["unrelated"], sentinel)
        self.assertEqual(old["currentSelectedRows"], [1])
        self.assertIs(old["hasError"], True)

    def test_reference_copy_uses_current_source_field_and_does_not_invoke_objects(self):
        kind = "Lde/dsa/pidt/datatypes/i18n/L10nText;"
        code = [{"opcode": 42}, {"opcode": 42}, self.ref("l10nFirstServiceResult", kind, 180),
                self.ref("statusAsL10nText", kind, 181)]
        reader = self.reader(code, {"l10nFirstServiceResult": kind, "statusAsL10nText": kind})
        for value in (object(), None):
            old = {"l10nFirstServiceResult": value}
            result = reader.apply_action(reader.action_ids[0], old)
            self.assertIs(result["statusAsL10nText"], value)
            self.assertNotIn("statusAsL10nText", old)
        with self.assertRaisesRegex(ValueError, "field-missing"):
            reader.apply_action(reader.action_ids[0], {})

    def test_string_field_copy_requires_string_or_explicit_null(self):
        code = [{"opcode": 42}, {"opcode": 42}, self.ref("srcRollenmodus", source._STR, 180),
                self.ref("valueAsStringResource", source._STR, 181)]
        reader = self.reader(code, {"srcRollenmodus": source._STR, "valueAsStringResource": source._STR})
        for value in (None, "", "source text"):
            result = reader.apply_action(reader.action_ids[0], {"srcRollenmodus": value})
            self.assertIs(result["valueAsStringResource"], value)
        for value in (1, True, [], {}):
            old = {"srcRollenmodus": value}
            with self.assertRaisesRegex(ValueError, "field-type"):
                reader.apply_action(reader.action_ids[0], old)
            self.assertNotIn("valueAsStringResource", old)

    def test_error_array_update_keeps_other_slots_and_local_aliases(self):
        code = [{"opcode": 42}, {"opcode": 19, "string": "routineResultError"}, self.ref("errorMessage", source._STR, 181),
                {"opcode": 42}, self.ref("arrErrStrPlaceHolder", "[Ljava/lang/String;", 180), {"opcode": 4},
                {"opcode": 42}, self.ref("serviceRollenModusStart", source._STR, 180), {"opcode": 83},
                {"opcode": 42}, {"opcode": 4}, self.ref("bActivateErrorHandler", "Z", 181)]
        fields = {"errorMessage": source._STR, "arrErrStrPlaceHolder": "[Ljava/lang/String;",
                  "serviceRollenModusStart": source._STR, "bActivateErrorHandler": "Z"}
        reader = self.reader(code, fields); array = ["first", "old", None, "last"]
        old = {"arrErrStrPlaceHolder": array, "otherAlias": array, "serviceRollenModusStart": "start-service"}
        result = reader.apply_action("UKN_XNS40DFJ41S35C81D8BB", old)
        self.assertEqual(result["arrErrStrPlaceHolder"], ["first", "start-service", None, "last"])
        self.assertIs(result["arrErrStrPlaceHolder"], result["otherAlias"])
        self.assertIsNot(result["arrErrStrPlaceHolder"], array)
        self.assertEqual(array, ["first", "old", None, "last"])
        self.assertEqual(result["errorMessage"], "routineResultError")
        self.assertIs(result["bActivateErrorHandler"], True)
        for invalid in (None, [], ["only"], ["one", 2], ("one", "two")):
            old = {"arrErrStrPlaceHolder": invalid, "serviceRollenModusStart": "start-service", "errorMessage": "old"}
            with self.subTest(invalid=invalid), self.assertRaises(ValueError):
                reader.apply_action(reader.action_ids[0], old)
            self.assertEqual(old["errorMessage"], "old")
        with self.assertRaisesRegex(ValueError, "field-missing"):
            reader.apply_action(reader.action_ids[0], {"arrErrStrPlaceHolder": array})

    def test_unknown_action_and_wrong_input_are_rejected_before_any_update(self):
        reader = self.reader([{"opcode": 42}, {"opcode": 4}, self.ref("finishFlag", "Z", 181)], {"finishFlag": "Z"})
        for oid in (None, [], "UKN_UNKNOWN", "UKN_XOR40DFJ411R5C81D8BB", "UKN_XNS40DFJ41G65C81D8BB"):
            with self.assertRaisesRegex(ValueError, "action-unsupported"):
                reader.apply_action(oid, {})
        for fields in (None, [], {1: "value"}):
            with self.assertRaisesRegex(ValueError, "fields-type"):
                reader.apply_action(reader.action_ids[0], fields)

    def test_calls_branches_writes_to_other_objects_or_types_reject_entire_body(self):
        first = [{"opcode": 42}, {"opcode": 4}, self.ref("finishFlag", "Z", 181)]
        for ins in ({"opcode": 182, "call": {"owner": "model/UI", "name": "call"}},
                    {"opcode": 184}, {"opcode": 167}, {"opcode": 177}, {"opcode": 179}):
            with self.subTest(ins=ins), self.assertRaises(ValueError):
                self.parse(first + [ins], {"finishFlag": "Z"})
        wrong = self.ref("finishFlag", "Z", 181); wrong["field"]["owner"] = "other/Class"
        with self.assertRaisesRegex(ValueError, "field-binding"):
            self.parse([{"opcode": 42}, {"opcode": 4}, wrong], {"finishFlag": "Z"})
        for literal in ({"opcode": 1}, {"opcode": 19, "string": "true"}, {"opcode": 18, "number": 1}):
            with self.assertRaises(ValueError):
                self.parse([{"opcode": 42}, literal, self.ref("finishFlag", "Z", 181)], {"finishFlag": "Z"})
        with self.assertRaisesRegex(ValueError, "assignment-type"):
            self.parse([{"opcode": 42}, {"opcode": 42}, self.ref("text", source._STR, 180),
                        self.ref("flag", "Z", 181)], {"text": source._STR, "flag": "Z"})

    def test_missing_return_and_unsupported_method_shapes_are_rejected(self):
        instructions = [{"opcode": 42}, {"opcode": 4}, self.ref("flag", "Z", 181), {"opcode": 177}]
        for changes in ({"exceptionHandlers": [{}]}, {"access": 9}, {"descriptor": "()Z"},
                        {"instructions": instructions[:-1]}, {"instructions": [{"opcode": 177}]}):
            method = {"access": 1, "descriptor": "()V", "exceptionHandlers": [], "instructions": instructions, **changes}
            with self.subTest(changes=changes), self.assertRaises(ValueError):
                source._literal_state_changes(method, {"flag": "Z"})

    def test_state_action_reader_requires_both_original_fingerprints(self):
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            source.PsmRollerSourceActions(b"different flow", b"different runtime")

    def test_trigger_requires_actual_boolean_and_does_not_admit_ui_events(self):
        reader = self.reader([{"opcode": 42}, {"opcode": 4}, self.ref("finishFlag", "Z", 181)], {"finishFlag": "Z"})
        for oid in reader.trigger_ids:
            for value in (False, True):
                self.assertIs(reader.evaluate_trigger(oid, {"testTrigger": value}), value)
            for value in (0, 1, None, "false"):
                with self.assertRaisesRegex(ValueError, "trigger-type"):
                    reader.evaluate_trigger(oid, {"testTrigger": value})
            for fields in ({}, [], None):
                with self.assertRaisesRegex(ValueError, "trigger-missing"):
                    reader.evaluate_trigger(oid, fields)
        for oid in ("UKN_X5V40DFJ419S5C81D8BB", "UKN_X6T40DFJ41MB5C81D8BB", "UKN_XLU40DFJ41CQ5C81D8BB", None, []):
            with self.assertRaisesRegex(ValueError, "trigger-unsupported"):
                reader.evaluate_trigger(oid, {"testTrigger": True})

    def setup_reader(self):
        return self.reader([{"opcode": 42}, {"opcode": 4}, self.ref("finishFlag", "Z", 181)], {"finishFlag": "Z"})

    def test_service_names_keep_prior_errors_and_do_not_trim_or_default_values(self):
        reader = self.setup_reader(); oid = reader.setup_ids[0]
        names = ("RollenmodusStartRoutine", "RollenmodusRequestRoutineResults", "RollenmodusStopRoutine")
        mapping = dict(zip(names, (" start ", "result", "stop")))
        for prior in (False, True):
            state = {"mapService": mapping, "serviceReadError": prior}
            result = reader.apply_setup(oid, state)
            self.assertIs(result["serviceReadError"], prior)
            self.assertEqual(result["serviceRollenModusStart"], " start ")
            self.assertEqual(result["serviceRollenModusRequest"], "result")
            self.assertEqual(result["serviceRollenModusStop"], "stop")
            self.assertNotIn("serviceRollenModusStart", state)
        for missing in names:
            for value in (None, ""):
                changed = {**mapping, missing: value}
                self.assertIs(reader.apply_setup(oid, {"mapService": changed, "serviceReadError": False})["serviceReadError"], True)
            changed = {key: value for key, value in mapping.items() if key != missing}
            self.assertIs(reader.apply_setup(oid, {"mapService": changed})["serviceReadError"], True)

    def test_service_null_map_and_bad_cast_preserve_source_partial_assignments(self):
        reader = self.setup_reader(); oid = reader.setup_ids[0]
        old = {"mapService": None, "serviceRollenModusStart": "old-start", "serviceRollenModusRequest": "old-result", "serviceRollenModusStop": "old-stop"}
        result = reader.apply_setup(oid, old)
        self.assertIs(result["serviceReadError"], True)
        self.assertEqual(result["serviceRollenModusStart"], "old-start")
        for value in (0, False, [], {}):
            changed = {**old, "mapService": {"RollenmodusStartRoutine": "new-start",
                       "RollenmodusRequestRoutineResults": value, "RollenmodusStopRoutine": "new-stop"}}
            result = reader.apply_setup(oid, changed)
            self.assertEqual(result["serviceRollenModusStart"], "new-start")
            self.assertEqual(result["serviceRollenModusRequest"], "old-result")
            self.assertEqual(result["serviceRollenModusStop"], "old-stop")
            self.assertIs(result["serviceReadError"], True)
            self.assertEqual(changed["serviceRollenModusStart"], "old-start")

    def test_config_checks_all_keys_before_any_assignment_and_preserves_error(self):
        reader = self.setup_reader(); oid = reader.setup_ids[1]
        mapping = {key: "value:" + key for key, _ in source._CONFIG_FIELDS}
        for missing in mapping:
            changed = {key: value for key, value in mapping.items() if key != missing}
            state = {"mapConfig": changed, "routineStarted": "old", "configError": False}
            result = reader.apply_setup(oid, state)
            self.assertIs(result["configError"], True)
            self.assertEqual(result["routineStarted"], "old")
            self.assertNotIn("requestParam2", result)
        for prior in (False, True):
            result = reader.apply_setup(oid, {"mapConfig": mapping, "configError": prior})
            self.assertIs(result["configError"], prior)
            for key, field in source._CONFIG_FIELDS:
                self.assertEqual(result[field], mapping[key])
        result = reader.apply_setup(oid, {"mapConfig": dict.fromkeys(mapping), "configError": False})
        self.assertIs(result["configError"], False)
        self.assertIsNone(result["routineStarted"])

    def test_bad_config_map_or_cast_fails_without_mutating_input(self):
        reader = self.setup_reader(); oid = reader.setup_ids[1]
        for value in (None, [], "map"):
            with self.assertRaisesRegex(ValueError, "config-map-type"):
                reader.apply_setup(oid, {"mapConfig": value})
        for value in (1, False, [], {}):
            mapping = {key: "value" for key, _ in source._CONFIG_FIELDS}
            mapping["ReqParam_2.value[0]"] = value
            state = {"mapConfig": mapping, "routineStarted": "old"}
            with self.assertRaisesRegex(ValueError, "config-value-type"):
                reader.apply_setup(oid, state)
            self.assertEqual(state["routineStarted"], "old")

    def test_error_precedence_and_success_preserve_unwritten_fields(self):
        reader = self.setup_reader(); oid = reader.setup_ids[2]
        for bits in range(32):
            state = {key: bool(bits & (1 << n)) for n, key in enumerate(
                ("serviceReadError", "configError", "hasError", "bActivateErrorHandler", "startRequestRoutine"))}
            array = ["first", "old", "last"]
            state.update(errorMessage="old-error", arrErrStrPlaceHolder=array, alias=array,
                         strDiffResultFileName="diff", strCtsConfigMap="config", errorMapFileName="errors")
            result = reader.apply_setup(oid, state)
            if bits & 7:
                expected = ("diffFileError", "diff") if bits & 1 else ("configElementNotFound", "config") if bits & 2 else ("configurationError", "errors")
                self.assertEqual(result["errorMessage"], expected[0])
                self.assertEqual(result["arrErrStrPlaceHolder"], ["first", expected[1], "last"])
                self.assertIs(result["arrErrStrPlaceHolder"], result["alias"])
                self.assertIs(result["bActivateErrorHandler"], True)
                self.assertEqual(result["startRequestRoutine"], state["startRequestRoutine"])
            else:
                self.assertIs(result["startRequestRoutine"], True)
                self.assertEqual(result["bActivateErrorHandler"], state["bActivateErrorHandler"])
                self.assertEqual(result["errorMessage"], "old-error")
                self.assertIs(result["arrErrStrPlaceHolder"], array)
            self.assertEqual(array, ["first", "old", "last"])

    def test_error_evaluation_short_circuits_and_rejects_unknown_state(self):
        reader = self.setup_reader(); oid = reader.setup_ids[2]
        state = {"serviceReadError": True, "strDiffResultFileName": None, "arrErrStrPlaceHolder": ["first", "old"]}
        result = reader.apply_setup(oid, state)
        self.assertIsNone(result["arrErrStrPlaceHolder"][1])
        self.assertNotIn("configError", result)
        for value in (0, 1, "false", None):
            with self.assertRaisesRegex(ValueError, "field-type:serviceReadError"):
                reader.apply_setup(oid, {"serviceReadError": value})
        with self.assertRaisesRegex(ValueError, "field-missing:configError"):
            reader.apply_setup(oid, {"serviceReadError": False})
        for invalid in (None, [], "UKN_UNKNOWN", "UKN_X6U40DFJ41NK5C81D8BB"):
            with self.assertRaisesRegex(ValueError, "setup-node-unsupported"):
                reader.apply_setup(invalid, {})

    def test_maps_are_data_and_custom_map_callbacks_are_not_executed(self):
        reader = self.setup_reader()
        class CallbackMap(dict):
            def get(self, *args):
                raise AssertionError("untrusted callback executed")
            def __contains__(self, *args):
                raise AssertionError("untrusted callback executed")
        for oid, key in zip(reader.setup_ids[:2], ("mapService", "mapConfig")):
            with self.assertRaises(ValueError):
                reader.apply_setup(oid, {key: CallbackMap()})
        class CallbackKey(str):
            __hash__ = str.__hash__
            def __eq__(self, other):
                raise AssertionError("map key callback executed")
        for oid, key, name in ((reader.setup_ids[0], "mapService", "RollenmodusStartRoutine"),
                               (reader.setup_ids[1], "mapConfig", "RoutineStarted.value[0]")):
            mapping = {CallbackKey(name): "value"}
            with self.assertRaisesRegex(ValueError, "map-key-type"):
                reader.apply_setup(oid, {key: mapping})


if __name__ == "__main__":
    unittest.main()
