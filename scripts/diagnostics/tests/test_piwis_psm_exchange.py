import dataclasses
from types import SimpleNamespace
import unittest

from scripts.diagnostics import piwis_psm_exchange as source
from scripts.diagnostics.piwis_psm_dispatch import PsmRollerSourceDispatch, PsmSourceExecutionLane
from scripts.diagnostics.piwis_psm_execution import PsmRollerSourceExecution, _CALLS
from scripts.diagnostics.piwis_psm_response import PsmRollerSourceReplyActions, PsmSourceResponseValue
from scripts.diagnostics.piwis_psm_presentation import PsmSourceText
from scripts.diagnostics.piwis_psm_session import PsmSourceEcu
from scripts.diagnostics.piwis_psm_roller import _MODE_SOURCE_TEXT, _LABEL_IDS
from scripts.diagnostics.tests import test_piwis_psm_execution as execution_fixture
from scripts.diagnostics.tests import test_piwis_psm_response as response_fixture


class PiwisPsmExchangeTests(unittest.TestCase):
    def flow(self):
        # Orchestration-only fixture. Original metadata and callbacks execute
        # separately in the retained-source JVM verification.
        fixture = response_fixture.PiwisPsmResponseTests(); fixture.setUp()
        flow = object.__new__(source.PsmRollerSourceExchange)
        flow.responses, flow.evaluator = fixture.reader(), fixture.evaluator
        flow.execution = object.__new__(PsmRollerSourceExecution)
        flow.reply_actions = object.__new__(PsmRollerSourceReplyActions)
        flow.reply_actions._responses, flow.reply_actions._evaluator = flow.responses, flow.evaluator
        flow.service_nodes = {oid: dict(oidNext=nxt) for oid, nxt in (
            (source._SERVICE_ROOT, source._EXECUTE), (source._EXECUTE, source._DECISION),
            (source._SET_RESULTS, source._SUCCESS_END))}
        order = [source._GET_ROOT, "UKN_X1T9A3NG4114462B872D", source._GET_BODY,
                 "UKN_XS77BM18J00ACI7Q7", source._GET_END]
        flow.response_nodes = {oid: dict(oidNext=order[i + 1] if i < 4 else None)
                               for i, oid in enumerate(order)}
        return flow

    def fields(self, flow, action):
        fields = execution_fixture.PiwisPsmExecutionTests().fields()
        for role in source._FOLLOWUP:
            names = {"start": ("routineStarted", "routineRuns"),
                     "stop": ("routineStoppedSuccessful_1", "routineStoppedSuccessful_2"),
                     "result": ("functionActive", "functionTerminated")}[role]
            fields.update({name: flow.responses._texts[_LABEL_IDS[role][i]] for i, name in enumerate(names, 1)})
        fields.update(ecuData=PsmSourceEcu("source-location", "source-link", "PSM"),
            requestParametersList=[_MODE_SOURCE_TEXT[0]] if action == "start" else [],
            firstReqRoutine=False, serviceResultList=["old-result"], l10nFirstServiceResult=PsmSourceText("old"),
            l10nErrorMessage=PsmSourceText("old-error"), step=31)
        return fields

    def frame(self, action="start"):
        flow = self.flow(); fields = self.fields(flow, action)
        oid = next(oid for oid, spec in _CALLS.items() if spec[0] == action)
        layer = execution_fixture.PiwisPsmExecutionTests().layer()
        return flow, fields, flow.start_service(oid, fields, layer=layer, pdr_active=False)

    def reply(self, flow, action, status=1):
        text = flow.responses._texts[_LABEL_IDS[action][status]]
        return bytes((0x71, {"start": 1, "stop": 2, "result": 3}[action], 0, 10, status)), \
            [PsmSourceResponseValue("opaque", text)]

    def finish(self, flow, frame, status=1):
        payload, values = self.reply(flow, frame.call.action, status)
        frame.complete_service(frame.advance(), payload=payload, values=values, execution_succeeded=True)
        self.assertIsNone(frame.advance())
        return payload, values

    def test_fresh_outs_do_not_import_old_guide_results_or_error_message(self):
        flow, fields, frame = self.frame()
        self.assertEqual(frame.fields["resultList"], []); self.assertIsNone(frame.fields["l10nErrorMessage"])
        self.assertIsNot(frame.fields["resultList"], frame.fields["tmpResultList"])
        self.assertIs(frame.fields["hasError"], False)
        operation = frame.advance(); self.assertIs(frame.advance(), operation)
        self.assertEqual(frame.fields["resultList"], [])
        self.assertEqual(operation.request_pdu, bytes.fromhex("3101000a00"))
        payload, rows = self.reply(flow, "start")
        frame.complete_service(operation, payload=payload, values=rows, execution_succeeded=True)
        rows.clear(); frame.advance(); out = frame.return_to_psm_guide()
        self.assertIs(out["serviceResultList"], frame.fields["tmpResultList"])
        self.assertEqual(len(out["serviceResultList"]), 1)
        self.assertIsNone(out["l10nErrorMessage"]); self.assertIs(out["hasError"], False)
        self.assertEqual(fields["serviceResultList"], ["old-result"])
        self.assertEqual(len(frame.trace), 5)

    def test_unbound_basic_formals_use_source_factories_and_fresh_arrays(self):
        flow, fields, frame = self.frame(); _, _, other = self.frame()
        self.assertEqual(frame.fields["resultFilter"], [])
        self.assertIsNot(frame.fields["resultFilter"], other.fields["resultFilter"])
        self.assertEqual(frame.fields["tableRowKey"], "")
        self.assertTrue(frame.fields["translateResultsWithPdr"])
        self.finish(flow, frame)
        fields.update(frame.return_to_psm_guide())
        response = frame.start_response(source._FOLLOWUP["start"][0], fields)
        self.assertEqual(response.fields["serviceResult_AsMCDValues"], [])
        self.assertEqual(response.fields["serviceResult_firstMCDValue"], "")
        self.assertEqual(response.fields["serviceResult_AsL10nTextList"], [])
        self.assertIsNone(response.fields["serviceResult_firstL10nText"])
        # L10nText uses the source's no-instance strategy; the List is fresh.
        response.advance()
        self.assertEqual(len(response.fields["serviceResult_AsMCDValues"]), 1)

    def test_owned_operation_rejects_foreign_cloned_old_and_unknown_callbacks(self):
        flow, _, frame = self.frame(); op = frame.advance(); _, _, other = self.frame()
        payload, values = self.reply(flow, "start")
        for bad in (None, other.advance(), dataclasses.replace(op)):
            with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
                frame.complete_service(bad, payload=payload, values=values, execution_succeeded=True)
        frame.complete_service(op, payload=payload, values=values, execution_succeeded=True)
        with self.assertRaisesRegex(ValueError, "stale-or-foreign"):
            frame.complete_service(op, payload=payload, values=values, execution_succeeded=True)
        for success in (False, None, 1):
            flow, _, frame = self.frame(); op = frame.advance()
            frame.complete_service(op, payload=payload, values=values, execution_succeeded=success)
            self.assertIsNone(frame.advance())
            with self.assertRaises(ValueError): frame.return_to_psm_guide()
            with self.assertRaises(ValueError): frame.complete_service(op, payload=payload, values=values, execution_succeeded=True)

    def test_changed_unbound_formals_stop_before_request_or_result_acceptance(self):
        for phase in ("before-start", "before-result"):
            for name, value in (("resultFilter", ["unqualified.*"]), ("tableRowKey", "other"),
                                ("translateResultsWithPdr", False), ("updateButtonsOnError", False)):
                flow, _, frame = self.frame()
                operation = frame.advance() if phase == "before-result" else None
                if name == "resultFilter": frame.fields[name].extend(value)
                else: frame._state[name] = value
                with self.assertRaisesRegex(ValueError, "unbound-formals-changed"):
                    if operation is None: frame.advance()
                    else:
                        payload, values = self.reply(flow, "start")
                        frame.complete_service(operation, payload=payload, values=values, execution_succeeded=True)
                self.assertIsNotNone(frame.interrupted); self.assertEqual(frame.fields["tmpResultList"], [])
                with self.assertRaises(ValueError): frame.return_to_psm_guide()

    def test_partial_wrong_or_empty_reply_stops_without_returning_any_old_result(self):
        for kind in ("empty", "wrong-pdu", "wrong-text", "partial", "extra"):
            flow, _, frame = self.frame(); op = frame.advance(); payload, values = self.reply(flow, "start")
            if kind == "empty": values = []
            if kind == "wrong-pdu": payload = bytes.fromhex("7102000a01")
            if kind == "wrong-text": values = [PsmSourceResponseValue("1", "old")]
            if kind == "partial": values = [PsmSourceResponseValue("1", None)]
            if kind == "extra": values *= 2
            with self.assertRaises(ValueError): frame.complete_service(op, payload=payload, values=values, execution_succeeded=True)
            self.assertEqual(frame.fields["tmpResultList"], []); self.assertEqual(frame.fields["resultList"], [])
            with self.assertRaises(ValueError): frame.return_to_psm_guide()

    def test_known_exception_holds_at_missing_handler_and_never_exports_a_success(self):
        flow, _, frame = self.frame(); op = frame.advance(); message = PsmSourceText("observed current error")
        frame.fail_known_service(op, error_message=message)
        handler = frame.advance()
        self.assertIsInstance(handler, source.PsmSourceServiceErrorCall)
        self.assertEqual(handler.target_oid, "Scc_XJUCBQ1341U4FFBF381")
        self.assertEqual(handler.argument_snapshot(), dict(l10nErrorMessage=message,
            updateSubDescriptionOnError=True, updateButtonsOnError=True))
        self.assertIs(frame.advance(), handler); self.assertIs(frame.fields["l10nErrorMessage"], message)
        self.assertIs(frame.fields["hasError"], True)
        with self.assertRaises(ValueError): frame.return_to_psm_guide()
        payload, values = self.reply(flow, "start")
        with self.assertRaises(ValueError): frame.complete_service(handler, payload=payload, values=values, execution_succeeded=True)

    def test_response_outputs_are_fresh_only_one_bound_output_preserves_alias(self):
        for action in ("start", "stop", "result"):
            flow, fields, service = self.frame(action); self.finish(flow, service)
            fields.update(service.return_to_psm_guide())
            getter, own = source._FOLLOWUP[action]
            response = service.start_response(getter, fields)
            self.assertIsNone(response.fields["serviceResult_firstL10nText"])
            self.assertIs(service.start_response(getter, fields), response)
            with self.assertRaises(ValueError): response.return_to_psm_guide()
            response.advance(); out = response.return_to_psm_guide()
            self.assertEqual(set(out), {"l10nFirstServiceResult"})
            self.assertIs(out["l10nFirstServiceResult"], response.fields["serviceResult_AsL10nTextList"][0])
            self.assertEqual(len(response.trace), 5)
            fields.update(out); updated = response.consume_reply_action(own, fields)
            self.assertEqual(updated["step"], 1 if action == "result" else 31)
            self.assertIs(updated["hasError"], False)
            with self.assertRaises(ValueError): response.consume_reply_action(own, fields)
            with self.assertRaises(ValueError): service.start_response(getter, fields)

    def test_changed_request_source_ecu_first_flag_or_result_is_rejected(self):
        for action, change in (("start", "params"), ("start", "ecu"), ("result", "first"),
                               ("stop", "list-copy"), ("stop", "list-content")):
            flow, fields, service = self.frame(action); self.finish(flow, service); fields.update(service.return_to_psm_guide())
            if change == "params": fields["requestParametersList"] = [_MODE_SOURCE_TEXT[1]]
            if change == "ecu": fields["ecuData"] = PsmSourceEcu("other", "link", "name")
            if change == "first": fields["firstReqRoutine"] = True
            if change == "list-copy": fields["serviceResultList"] = list(fields["serviceResultList"])
            if change == "list-content": fields["serviceResultList"].clear()
            with self.assertRaises(ValueError): service.start_response(source._FOLLOWUP[action][0], fields)

    def lane(self, action="start"):
        flow, fields, _ = self.frame(action)
        layer = execution_fixture.PiwisPsmExecutionTests().layer(); service_oid = next(oid for oid, spec in _CALLS.items() if spec[0] == action)
        getter, own = source._FOLLOWUP[action]
        dispatch = object.__new__(PsmRollerSourceDispatch)
        dispatch._nodes = {service_oid: dict(nodeType=4, shouldStartAsynchronously=False),
            getter: dict(nodeType=4, shouldStartAsynchronously=False), own: dict(nodeType=12, shouldStartAsynchronously=False),
            "end": dict(nodeType=1)}
        dispatch._calls = {service_oid: "Scc_XA5B83T141D2FFBF381", getter: "Scc_X5ET4SO341EEFFBF381"}
        dispatch._fields = {k: "Ljava/lang/Object;" for k in fields}
        dispatch._fields.update(hasError="Z", step="I", firstReqRoutine="Z", serviceResultList="Ljava/util/List;")
        nexts = {service_oid: getter, getter: own, own: "end"}
        nav = SimpleNamespace(standard_navigation=lambda oid: SimpleNamespace(next_oid=nexts[oid], leaving_decision_oid=None))
        lane = PsmSourceExecutionLane(dispatch, fields, service_oid, nav, None)
        op = lane.advance(); frame = lane.start_service(op, source=flow, layer=layer, pdr_active=False)
        return lane, op, flow, layer, frame

    def test_main_owned_chain_prevents_generic_acks_and_unowned_reply_substitution(self):
        lane, op, flow, layer, service = self.lane()
        self.assertIs(lane.start_service(op, source=flow, layer=layer, pdr_active=False), service)
        with self.assertRaisesRegex(ValueError, "owned-service-pending"):
            lane.complete(op, field_updates={}, execution_succeeded=True)
        self.finish(flow, service); lane.complete_service(op, service)
        getter = lane.advance()
        with self.assertRaisesRegex(ValueError, "owned-service-result"):
            lane.complete(getter, field_updates={}, execution_succeeded=True)
        response = lane.start_service_response(getter)
        self.assertIs(lane.start_service_response(getter), response)
        response.advance(); lane.complete_service_response(getter, response)
        own = lane.advance(); payload, values = self.reply(flow, "start")
        with self.assertRaisesRegex(ValueError, "owned-service-result"):
            lane.apply_reply_action(own, source=flow.reply_actions, payload=payload, values=values)
        lane.apply_service_reply_action(own); self.assertIs(lane.fields["hasError"], False)
        self.assertIsNone(lane.advance()); self.assertEqual(lane.source_end_node, "end")
        with self.assertRaises(ValueError): lane.apply_service_reply_action(own)

    def test_main_foreign_frames_cannot_replace_current_completion(self):
        lane, op, flow, layer, frame = self.lane(); _, _, _, _, foreign = self.lane()
        with self.assertRaisesRegex(ValueError, "stale-or-foreign"): lane.complete_service(op, foreign)
        self.finish(flow, frame); lane.complete_service(op, frame)
        getter = lane.advance(); response = lane.start_service_response(getter)
        with self.assertRaisesRegex(ValueError, "stale-or-foreign"): lane.complete_service_response(getter, object())
        with self.assertRaises(ValueError): lane.complete_service(op, frame)

    def test_main_interruption_invalidates_wire_and_response_callbacks(self):
        for stage in ("wire", "getter", "own"):
            lane, op, flow, _, frame = self.lane()
            if stage == "wire":
                wire = frame.advance(); lane.interrupt("cancel")
                with self.assertRaises(ValueError): frame.complete_service(wire, payload=b"", values=[], execution_succeeded=True)
            else:
                self.finish(flow, frame); lane.complete_service(op, frame)
                getter = lane.advance(); response = lane.start_service_response(getter)
                if stage == "own":
                    response.advance(); lane.complete_service_response(getter, response)
                lane.interrupt("cancel")
                with self.assertRaises(ValueError): response.return_to_psm_guide()
            self.assertIsNone(lane.advance())

    def test_failed_or_changed_native_result_interrupts_parent_without_old_outputs(self):
        for change in ("unknown", "parameters", "result"):
            lane, op, flow, _, frame = self.lane()
            if change == "unknown":
                frame.complete_service(frame.advance(), payload=b"", values=[], execution_succeeded=None)
            else:
                self.finish(flow, frame)
                if change == "parameters": lane._state["requestParametersList"].clear()
                if change == "result": frame.fields["resultList"].clear()
            with self.assertRaises(ValueError): lane.complete_service(op, frame)
            self.assertEqual(lane.fields["serviceResultList"], ["old-result"])
            self.assertEqual(lane.fields["l10nErrorMessage"].origin_text, "old-error")

    def test_unqualified_sources_and_changed_owner_text_are_rejected(self):
        with self.assertRaises(ValueError): source.PsmRollerSourceExchange(b"bad", b"bad", execution_script=b"bad",
            response_script=b"bad", responses=object(), evaluator=object())
        flow, fields, service = self.frame(); self.finish(flow, service); fields.update(service.return_to_psm_guide())
        response = service.start_response(source._FOLLOWUP["start"][0], fields); response.advance()
        fields.update(response.return_to_psm_guide())
        fields["l10nFirstServiceResult"] = PsmSourceText(fields["l10nFirstServiceResult"].origin_text)
        with self.assertRaisesRegex(ValueError, "owner-mismatch"):
            response.consume_reply_action(source._FOLLOWUP["start"][1], fields)

    def test_result_mutation_after_getter_stops_parent_without_applying_reply_action(self):
        lane, op, flow, _, frame = self.lane(); self.finish(flow, frame); lane.complete_service(op, frame)
        get = lane.advance(); response = lane.start_service_response(get); response.advance()
        lane.complete_service_response(get, response); own = lane.advance()
        lane._state["serviceResultList"].clear()
        before = lane.fields
        with self.assertRaises(ValueError): lane.apply_service_reply_action(own)
        self.assertEqual(lane.fields, before); self.assertIsNone(lane.advance())
        self.assertEqual(lane.interrupted, "service-reply-failed-or-unknown")


if __name__ == "__main__":
    unittest.main()
