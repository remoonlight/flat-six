import dataclasses
import unittest
from unittest.mock import Mock

from scripts.diagnostics import piwis_psm_bindings as bindings
from scripts.diagnostics import piwis_psm_dispatch as dispatch
from scripts.diagnostics.tests import test_piwis_psm_dispatch as lane_tests


def call_bindings():
    source = object.__new__(bindings.PsmRollerCallBindings)
    parameter = bindings.PsmSourceParameterBinding
    source._calls = {"call": bindings.PsmSourceCallBinding("call", "Scc_fixture", (
        parameter("input", 1, False, "UNICODE2STRING", "MDataElementDescription", "name", ""),
        parameter("counter", 3, False, "INT32", "MDataElementDescription", "count", ""),
        parameter("error", 2, False, "BOOLEAN", "MDataElementDescription", "hasError", ""),
        parameter("optional", 1, True, "Map", "MNonexistentDataElementDescription", None, None),
        parameter("ignored", 2, True, "INT32", "MNonexistentDataElementDescription", None, None),
        parameter("flag", 1, True, "BOOLEAN", "MDefaultValueDescription", "true", "true"),
        parameter("holder", 1, False, "List", "MDataElementDescription", "items", ""),
    ))}
    return source


class PiwisPsmBindingsTests(unittest.TestCase):
    def test_only_in_and_inout_are_copied_with_constant_and_shared_holder(self):
        source = call_bindings(); items = ["initial"]
        values = source.inputs("call", dict(name="current", count=7, items=items), target_oid="Scc_fixture")
        self.assertEqual(values, dict(input="current", counter=7, flag=True, holder=items))
        self.assertIs(values["holder"], items)
        values["holder"].append("shared")
        self.assertEqual(items, ["initial", "shared"])
        # Missing OUT and unbound optional fields are never fetched from caller.
        self.assertNotIn("error", values); self.assertNotIn("optional", values)

    def test_wrong_call_or_missing_input_cannot_produce_a_parameter_plan(self):
        source = call_bindings()
        with self.assertRaisesRegex(ValueError, "source-call-required"):
            source.inputs("call", {}, target_oid="other")
        for fields in (None, {}, dict(name="current", count=True, items=[]),
                       dict(name="current", count=2**31, items=[])):
            with self.assertRaises(ValueError): source.inputs("call", fields, target_oid="Scc_fixture")

    def test_only_bound_outputs_are_required_and_ignored_outputs_are_not_evaluated(self):
        source = call_bindings()
        self.assertEqual(source.outputs("call", dict(counter=9, error=False), target_oid="Scc_fixture"),
                         dict(count=9, hasError=False))
        # Source skips nonexistent outputs before reading/type conversion.
        self.assertEqual(source.outputs("call", dict(counter=9, error=False, ignored=object()),
                                       target_oid="Scc_fixture"), dict(count=9, hasError=False))

    def test_missing_unknown_and_wrong_typed_outputs_do_not_mutate_caller(self):
        source = call_bindings(); state = dict(count=1, hasError=True)
        for outputs in ({}, {"counter": 9}, dict(counter=9, error=0),
                        dict(counter=9, error=False, input="unknown")):
            with self.assertRaises(ValueError):
                state.update(source.outputs("call", outputs, target_oid="Scc_fixture"))
            self.assertEqual(state, dict(count=1, hasError=True))

    def test_reference_types_keep_null_and_aliases_and_scalar_types_are_strict(self):
        for kind, value in (("BOOLEAN", False), ("INT32", -(2**31)), ("INT32", 2**31-1),
                            ("UNICODE2STRING", None), ("UNICODE2STRING_ARRAY", [None, "x"]),
                            ("List", None), ("Map", {}), ("EcuData", object())):
            bindings._validate_value(kind, value)
        for kind, value in (("BOOLEAN", 1), ("INT32", True), ("INT32", -(2**31)-1),
                            ("INT32", 2**31), ("List", ()), ("Map", []),
                            ("UNICODE2STRING_ARRAY", [1]), ("unknown", None)):
            with self.assertRaises(ValueError): bindings._validate_value(kind, value)

    def test_changed_source_is_rejected_before_catalog_use(self):
        with self.assertRaisesRegex(ValueError, "fingerprint"):
            bindings.PsmRollerCallBindings(b"changed", b"changed")


class PiwisPsmBoundLaneTests(unittest.TestCase):
    def lane(self, *, asynchronous=False, screen=False):
        source, lane = lane_tests.PiwisPsmDispatchTests().dispatcher(asynchronous=asynchronous)
        if asynchronous: source._nodes["call"]["nodeType"] = 5
        if screen: source._nodes["call"]["nodeType"] = 10
        source._bindings = call_bindings()
        source._fields["items"] = "Ljava/util/List;"
        lane._state["items"] = ["current"]
        return lane, lane.advance()

    def test_current_snapshot_is_owned_and_raw_completion_cannot_bypass_mapping(self):
        lane, op = self.lane(); values = lane.call_parameters(op)
        self.assertEqual(values["input"], "old"); self.assertEqual(values["counter"], 0)
        values["input"] = "changed copy"
        self.assertEqual(lane.call_parameters(op)["input"], "old")
        self.assertIs(values["holder"], lane.fields["items"])
        with self.assertRaisesRegex(ValueError, "bound-call-result-required"):
            lane.complete(op, field_updates={"count": 99}, execution_succeeded=True)
        lane.complete_bound_call(op, outputs=dict(counter=8, error=False), execution_succeeded=True)
        self.assertEqual(lane.fields["count"], 8); self.assertFalse(lane.fields["hasError"])
        with self.assertRaises(ValueError): lane.call_parameters(op)

    def test_foreign_or_uncaptured_completion_cannot_apply_outputs(self):
        lane, op = self.lane()
        with self.assertRaisesRegex(ValueError, "current-parameter-plan-required"):
            lane.complete_bound_call(op, outputs=dict(counter=8, error=False), execution_succeeded=True)
        lane.call_parameters(op)
        for foreign in (None, dataclasses.replace(op), self.lane()[1]):
            with self.assertRaises(ValueError): lane.call_parameters(foreign)
        self.assertEqual(lane.fields["count"], 0)

    def test_invalid_or_unknown_result_interrupts_without_partial_outputs(self):
        for success, outputs in ((True, dict(counter=8, error=1)), (None, object()), (False, object())):
            lane, op = self.lane(); lane.call_parameters(op)
            if success is True:
                with self.assertRaises(ValueError): lane.complete_bound_call(op, outputs=outputs, execution_succeeded=success)
            else: lane.complete_bound_call(op, outputs=outputs, execution_succeeded=success)
            self.assertIsNotNone(lane.interrupted); self.assertEqual(lane.fields["count"], 0)
            with self.assertRaises(ValueError):
                lane.complete_bound_call(op, outputs=dict(counter=8, error=False), execution_succeeded=True)

    def test_async_start_and_return_have_separate_bindings_and_do_not_reposition_parent(self):
        lane, op = self.lane(asynchronous=True); lane.call_parameters(op)
        lane.acknowledge_bound_async_start(op, execution_succeeded=True)
        self.assertEqual(lane.fields["count"], 0); self.assertEqual(lane.active_async_operations, (op,))
        action = lane.advance()
        with self.assertRaisesRegex(ValueError, "bound-async-result-required"):
            lane.finish_async(op, field_updates={"count": 8}, execution_succeeded=True)
        with self.assertRaises(ValueError):
            lane.finish_bound_async(dataclasses.replace(op), outputs=dict(counter=8, error=False), execution_succeeded=True)
        lane.finish_bound_async(op, outputs=dict(counter=8, error=False), execution_succeeded=True)
        self.assertIs(lane.advance(), action); self.assertEqual(lane.fields["count"], 8)
        self.assertEqual(lane.active_async_operations, ())

    def test_unknown_async_keeps_child_and_plan_and_interrupts_owned_dependencies(self):
        lane, op = self.lane(asynchronous=True); lane.call_parameters(op)
        lane.acknowledge_bound_async_start(op, execution_succeeded=True)
        child = Mock(); lane._cts_start_binding = (child,)
        lane.finish_bound_async(op, outputs=object(), execution_succeeded=None)
        child.interrupt.assert_called_once_with()
        self.assertEqual(lane.active_async_operations, (op,)); self.assertIn(id(op), lane._bound_async)
        self.assertEqual(lane.fields["count"], 0)
        with self.assertRaises(ValueError):
            lane.finish_bound_async(op, outputs=dict(counter=8, error=False), execution_succeeded=True)

    def test_invalid_async_outputs_keep_ownership_and_state(self):
        lane, op = self.lane(asynchronous=True); lane.call_parameters(op)
        lane.acknowledge_bound_async_start(op, execution_succeeded=True)
        with self.assertRaises(ValueError): lane.finish_bound_async(op, outputs={}, execution_succeeded=True)
        self.assertEqual(lane.active_async_operations, (op,)); self.assertIn(id(op), lane._bound_async)
        self.assertEqual(lane.fields["count"], 0); self.assertIsNotNone(lane.interrupted)

    def test_screen_metadata_is_inspectable_but_generic_completion_and_async_start_reject_it(self):
        lane, op = self.lane(asynchronous=True, screen=True); lane.call_parameters(op)
        with self.assertRaisesRegex(ValueError, "screen-binding-required"):
            lane.complete_bound_call(op, outputs={}, execution_succeeded=True)
        with self.assertRaisesRegex(ValueError, "screen-or-synchronous-binding-required"):
            lane.acknowledge_bound_async_start(op, execution_succeeded=True)
        with self.assertRaisesRegex(ValueError, "bound-call-result-required"):
            lane.complete(op, field_updates={}, execution_succeeded=True)


if __name__ == "__main__":
    unittest.main()
