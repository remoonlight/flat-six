import dataclasses
from types import SimpleNamespace
import unittest

from scripts.diagnostics import piwis_psm_start as source
from scripts.diagnostics.piwis_psm_dispatch import PsmRollerSourceDispatch, PsmSourceExecutionLane
from scripts.diagnostics.piwis_psm_presentation import PsmSourcePresentationContext


class PiwisPsmStartTests(unittest.TestCase):
    def reader(self):
        # An isolated orchestration graph. Retained original nodes/actions and
        # actual/formal metadata are independently checked in the JVM probe.
        r = object.__new__(source.PsmRollerSourceCtsStart)
        order = [source._ROOT, "UKN_XF1KTKT841JMFFBF381", "UKN_XNSM9JT84119FFBF381", source._GET,
                 "UKN_X7AO8JT841S8FFBF381", source._EXECUTE, "UKN_X6TTBJT841R9FFBF381",
                 "UKN_XJ80UKT841OMFFBF381", source._END]
        r.nodes = {oid: dict(oid=oid, nodeType=9 if i == 0 else 1 if i == 8 else
                            4 if oid in source._CALLS else 12,
                            oidNext=order[i + 1] if i < 8 else None) for i, oid in enumerate(order)}
        return r

    def inputs(self):
        return dict(strCtsName="PSM", descriptionInfoText="description", subdescriptionLoadText=None,
                    pidtMcdConvenience="old-output-must-not-enter")

    def context(self, *, bars=None, present=True):
        bar = PsmSourcePresentationContext(description="old-description", sub_description="old-sub")
        return source.PsmSourceCtsStartContext(present, object(), (bar, bar) if bars is None else bars)

    def frame(self, **kw):
        return self.reader().start(self.inputs(), context=kw.get("context", self.context()))

    def finish(self, frame, tasks=None):
        call = frame.advance()
        frame.complete_call(call, {"contextValue": tasks}, execution_succeeded=True)
        call = frame.advance()
        frame.complete_call(call, {}, execution_succeeded=True)
        self.assertIsNone(frame.advance())

    def test_source_initialization_does_not_import_old_out_or_skip_missing_children(self):
        frame = self.frame(); self.assertIs(type(frame.fields["pidtMcdConvenience"]), object)
        self.assertIsNot(frame.fields["pidtMcdConvenience"], self.frame().fields["pidtMcdConvenience"])
        self.assertIsNot(frame.fields["pidtMcdConvenience"], frame.fields["taskListAsObject"])
        self.assertEqual(frame.fields["taskList"], [])
        self.assertIsNot(frame.fields["taskList"], self.frame().fields["taskList"])
        self.assertIs(type(frame.fields["taskListAsObject"]), object)
        call = frame.advance(); self.assertEqual(call.target_oid, source._CALLS[source._GET])
        self.assertEqual(call.argument_snapshot(), {"contextKey": "DSA_UTIL_CTS_START_TASKS"})
        self.assertIs(frame.advance(), call)
        with self.assertRaisesRegex(ValueError, "not-complete"): frame.return_to_psm_guide()

    def test_list_aliases_current_inputs_and_discarded_parent_output(self):
        context = self.context(); frame = self.frame(context=context); tasks = [object()]
        call = frame.advance(); frame.complete_call(call, {"contextValue": tasks}, execution_succeeded=True)
        call = frame.advance(); self.assertEqual(call.target_oid, source._CALLS[source._EXECUTE])
        self.assertIs(call.argument_snapshot()["taskList"], tasks)
        tasks.append("later"); self.assertEqual(len(call.argument_snapshot()["taskList"]), 2)
        self.assertEqual(call.argument_snapshot()["ctsName"], "PSM")
        frame.complete_call(call, {}, execution_succeeded=True); frame.advance()
        self.assertIs(frame.fields["pidtMcdConvenience"], context.mcd_library)
        self.assertEqual(context.message_bars[0].description, "description")
        self.assertIsNone(context.message_bars[1].sub_description)
        self.assertEqual(frame.return_to_psm_guide(), {})
        self.assertEqual(len(frame.trace), 9)

    def test_null_list_is_not_replaced_and_non_list_stops_after_get(self):
        frame = self.frame(); self.finish(frame, None); self.assertIsNone(frame.fields["taskList"])
        for bad in (object(), {}, (), "", 0):
            frame = self.frame(); initial = frame.fields["taskList"]
            call = frame.advance(); frame.complete_call(call, {"contextValue": bad}, execution_succeeded=True)
            with self.assertRaises(source.PsmSourceCtsStartActionError): frame.advance()
            self.assertIs(frame.fields["taskList"], initial)
            self.assertIs(frame.fields["taskListAsObject"], bad)
            self.assertEqual(frame.interrupted, "own-action-failed")
            self.assertIsNone(frame.advance())
            with self.assertRaises(ValueError): frame.return_to_psm_guide()

    def test_both_context_getters_and_null_mcd_library_are_observations(self):
        for context in (None, self.context(present=False)):
            frame = self.frame(context=context)
            with self.assertRaises(source.PsmSourceCtsStartActionError): frame.advance()
            self.assertIs(type(frame.fields["pidtMcdConvenience"]), object)
        context = source.PsmSourceCtsStartContext(True, None, self.context().message_bars)
        frame = self.frame(context=context); self.finish(frame)
        self.assertIsNone(frame.fields["pidtMcdConvenience"])

    def test_second_bar_failure_preserves_first_update_and_does_not_complete(self):
        bar = PsmSourcePresentationContext(description="old", sub_description="untouched")
        frame = self.frame(context=self.context(bars=(bar, None)))
        call = frame.advance(); frame.complete_call(call, {"contextValue": []}, execution_succeeded=True)
        call = frame.advance(); frame.complete_call(call, {}, execution_succeeded=True)
        with self.assertRaises(source.PsmSourceCtsStartActionError): frame.advance()
        self.assertEqual(bar.description, "description"); self.assertEqual(bar.sub_description, "untouched")
        self.assertNotIn(source._END, frame.trace)
        with self.assertRaises(ValueError): frame.return_to_psm_guide()

    def test_current_owned_calls_exact_output_sets_and_failure_do_not_advance(self):
        frame = self.frame(); call = frame.advance()
        for bad in (None, dataclasses.replace(call), self.frame().advance()):
            with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
                frame.complete_call(bad, {"contextValue": []}, execution_succeeded=True)
        for out in ({}, {"contextValue": [], "extra": True}):
            with self.assertRaisesRegex(ValueError, "exact-current"):
                frame.complete_call(call, out, execution_succeeded=True)
            self.assertIs(frame.advance(), call)
        for success in (False, None, 1):
            frame = self.frame(); call = frame.advance()
            frame.complete_call(call, {"contextValue": []}, execution_succeeded=success)
            self.assertIsNone(frame.advance())
            with self.assertRaises(ValueError): frame.complete_call(call, {"contextValue": []}, execution_succeeded=True)

    def lane(self):
        r = object.__new__(PsmRollerSourceDispatch)
        r._nodes = {source._PARENT: dict(nodeType=4, shouldStartAsynchronously=False),
                    "after-start": dict(nodeType=1)}
        r._fields = {k: "Ljava/lang/String;" for k in self.inputs()}
        r._calls = {source._PARENT: "Scc_11930430706404613"}
        decisions = SimpleNamespace(standard_navigation=lambda oid: SimpleNamespace(
            next_oid="after-start", leaving_decision_oid=None))
        return PsmSourceExecutionLane(r, self.inputs(), source._PARENT, decisions, None)

    def test_lane_requires_its_completed_child_and_discards_unbound_library_output(self):
        lane = self.lane(); op = lane.advance(); reader = self.reader(); context = self.context()
        frame = lane.start_cts_start(op, source=reader, context=context)
        self.assertIs(lane.start_cts_start(op, source=reader, context=context), frame)
        with self.assertRaisesRegex(ValueError, "inputs-changed"):
            lane.start_cts_start(op, source=reader, context=self.context())
        with self.assertRaisesRegex(ValueError, "owned-child-pending"):
            lane.complete(op, field_updates={}, execution_succeeded=True)
        with self.assertRaisesRegex(ValueError, "not-complete"): lane.complete_cts_start(op, frame)
        with self.assertRaisesRegex(ValueError, "stale-or-foreign-child"): lane.complete_cts_start(op, self.frame())
        self.finish(frame, []); lane.complete_cts_start(op, frame)
        self.assertEqual(lane.fields["pidtMcdConvenience"], "old-output-must-not-enter")
        self.assertIsNone(lane.advance()); self.assertEqual(lane.source_end_node, "after-start")
        with self.assertRaises(ValueError): lane.complete_cts_start(op, frame)

    def test_lane_interruption_invalidates_pending_child_callbacks(self):
        for failure in (False, None, "cancel"):
            lane = self.lane(); op = lane.advance()
            frame = lane.start_cts_start(op, source=self.reader(), context=self.context())
            call = frame.advance()
            if failure == "cancel": lane.interrupt("cancel")
            else: lane.complete(op, field_updates={}, execution_succeeded=failure)
            with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
                frame.complete_call(call, {"contextValue": []}, execution_succeeded=True)
            self.assertIsNone(lane.advance())

    def test_unqualified_sources_and_invalid_observations_are_rejected(self):
        with self.assertRaises(ValueError): source.PsmRollerSourceCtsStart(b"bad", b"bad", start_script=b"bad")
        for args in ((True, None, (None,)), (1, None, (None, None)), (True, None, (None, object()))):
            with self.assertRaises(ValueError): source.PsmSourceCtsStartContext(*args)
        with self.assertRaises(ValueError): self.reader().start(self.inputs(), context=object())
        with self.assertRaises(ValueError): PsmSourcePresentationContext(description=1)


if __name__ == "__main__":
    unittest.main()
