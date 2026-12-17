"""An explicit, source-pinned PSM execution lane without callbacks or I/O.

Decisions, guards and jumps use the retained runtime rules. Effectful nodes
yield owned operations; a caller must supply the current adapter result.
An asynchronous startup acknowledgement advances the caller but leaves the
child active. Its later return never repositions that caller. Parameter passing,
adapter/child implementations and concurrent manager scheduling remain separate.
Lane exhaustion is neither successful job completion nor safe vehicle stopping.
"""
from __future__ import annotations

from collections import deque
from dataclasses import dataclass

from .piwis_compilation import inspect_compilation
from .piwis_flow import description
from .piwis_psm_decisions import PsmRollerSourceDecisions, PsmSourceEventGate
from .piwis_psm_flow import inspect_psm_flow, PsmRollerSourceConditions
from .piwis_psm_guards import PsmRollerSourceGuards, PsmSourceGuardRestartHistory
from .piwis_psm_flow import PsmRollerSourceActions
from .piwis_psm_parameters import PsmRollerSourceParameters
from .piwis_psm_presentation import PsmRollerSourcePresentation, PsmSourcePresentationContext, PsmSourcePresentationError
from .piwis_psm_table import PsmRollerSourceTable, PsmSourceTableActionError
from .piwis_psm_returns import PsmSourceReturnMap, PsmSourceReturnSnapshot
from .piwis_psm_handback import PsmSourceCallHandback


@dataclass(frozen=True, eq=False)
class PsmSourceNodeOperation:
    node_oid: str
    kind: str
    target_oid: str | None
    asynchronous: bool
    erase_target_oid: str | None = None


@dataclass(frozen=True)
class PsmSourceLaneWait:
    node_oid: str
    kind: str


@dataclass(frozen=True, eq=False)
class PsmSourceGuardRestart:
    """An owned, already-selected source successor, not a vehicle retry."""
    root_oid: str
    next_oid: str | None


@dataclass(frozen=True, eq=False)
class PsmSourceGuardStart:
    """The first guard transition selected before delayed source activation."""
    root_oid: str
    next_oid: str | None


@dataclass(frozen=True)
class PsmSourceExecutionFailure:
    root_oid: str
    node_oid: str | None
    phase: str
    reason: str
    exception_kind: str | None


@dataclass(frozen=True, eq=False)
class PsmSourceModelChange:
    """One source DMMHC event for its engine, without captured model fields."""
    root_oid: str


_KINDS = {4: "script", 5: "cts", 10: "screen", 11: "erase", 12: "action"}
_SOURCE_STEP_COMPLETE = object()


class PsmRollerSourceDispatch:
    def __init__(self, workflow: bytes, node_runtime: bytes, *, experimental_snapshot_fix: bool):
        if type(experimental_snapshot_fix) is not bool:
            raise ValueError("psm-dispatch-runtime-setting-required")
        model = inspect_psm_flow(workflow, node_runtime)
        compiled = inspect_compilation(workflow)
        self._nodes = {n["oid"]: dict(n) for n in model["model"]["nodes"]}
        self._fields = {f["name"]: f["descriptor"] for f in compiled["classes"][0]["class"]["fields"]
                        if not f["access"] & 8}
        self._calls = {}
        for call in description(compiled)["dependencies"]:
            oid = call["nodeOID"]
            if (not call["bindingVerified"] or oid in self._calls or oid not in self._nodes
                    or call["kind"] != {4: "newScriptOID", 5: "newCTSOID", 10: "newScreenOID"}.get(
                        self._nodes[oid]["nodeType"])):
                raise ValueError("psm-dispatch-source-call-binding")
            self._calls[oid] = call["targetOID"]
        expected = {oid for oid, n in self._nodes.items() if n["nodeType"] in (4, 5, 10)}
        roots = tuple(oid for oid, n in self._nodes.items() if n["nodeType"] == 9)
        if (set(self._calls) != expected or len(expected) != 19 or len(roots) != 1
                or model["unresolvedNodeReferences"] or set(n["nodeType"] for n in self._nodes.values())
                - {1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12}):
            raise ValueError("psm-dispatch-source-shape")
        self._root = roots[0]
        self._end_descriptions = {n['endNodeOID']: dict(n) for n in model['model']['endNodes'] if n is not None}
        ends = {oid for oid, n in self._nodes.items() if n['nodeType'] == 1}
        if (set(self._end_descriptions) != ends or any(
                n.get('parmName') is not None or n.get('stringResourceOID') is not None
                for n in self._end_descriptions.values())):
            raise ValueError('psm-dispatch-source-end-description')
        for node in self._nodes.values():
            if node["nodeType"] == 11 and self._nodes.get(node["mEraseTargetId"], {}).get("nodeType") != 10:
                raise ValueError("psm-dispatch-source-erase-target")
        self._workflow, self._runtime, self._fix = workflow, node_runtime, experimental_snapshot_fix
        self._local_readers = None
        self._bindings = None

    def _call_bindings(self):
        if self._bindings is None:
            from .piwis_psm_bindings import PsmRollerCallBindings
            self._bindings = PsmRollerCallBindings(self._workflow, self._runtime)
        return self._bindings

    def _local_actions(self):
        if self._local_readers is None:
            self._local_readers = (
                PsmRollerSourceActions(self._workflow, self._runtime),
                PsmRollerSourceParameters(self._workflow, self._runtime),
                PsmRollerSourceTable(self._workflow, self._runtime),
                PsmRollerSourcePresentation(self._workflow, self._runtime))
        return self._local_readers

    def _validate_fields(self, fields, *, complete=False):
        if (type(fields) is not dict or any(type(k) is not str or k not in self._fields for k in fields)
                or complete and set(fields) != set(self._fields)):
            raise ValueError("psm-dispatch-fields-incomplete-or-unknown")
        for name, value in fields.items():
            kind = self._fields[name]
            if (kind == "Z" and type(value) is not bool
                    or kind in ("I", "B") and (type(value) is not int
                        or not (-(2**31) <= value < 2**31) or kind == "B" and not -128 <= value <= 127)
                    or kind == "Ljava/lang/String;" and value is not None and type(value) is not str
                    or kind == "Ljava/util/List;" and value is not None and type(value) is not list
                    or kind == "Ljava/util/Map;" and value is not None and type(value) is not dict):
                raise ValueError("psm-dispatch-field-type:" + name)

    def start(self, fields, *, root_oid=None):
        self._validate_fields(fields, complete=True)
        root = self._root if root_oid is None else root_oid
        if type(root) is not str or root not in self._nodes or self._nodes[root]["nodeType"] not in (8, 9):
            raise ValueError("psm-dispatch-source-root-required")
        return PsmSourceExecutionLane(self, fields, root,
            PsmRollerSourceDecisions(self._workflow, self._runtime, experimental_snapshot_fix=self._fix),
            PsmRollerSourceGuards(self._workflow, self._runtime))


class PsmSourceExecutionLane:
    def __init__(self, source, fields, root, decisions, guards):
        self._source, self._state, self._current = source, dict(fields), root
        self._decisions, self._guards = decisions, guards
        self._pending = self._pending_navigation = None
        self._async = {}
        self._trace = deque(maxlen=4096)
        self._previous = None
        self._movement_count = 0
        self._end = self._interrupted = None
        self._cts_start_binding = None
        self._service_binding = self._service_exchange = None
        self._bound_parameters = None
        self._bound_async = {}
        self._root = root
        self._guard_history = (PsmSourceGuardRestartHistory(guards, root)
                               if source._nodes[root]["nodeType"] == 8 else None)
        self._restart_child = None
        self._guard_restart = None
        self._guard_start = None
        self._guard_step_pending = False
        self._parameter_return_hook = None
        self._dynamic_step = False
        self._call_step_pending = False

    @property
    def fields(self):
        # Preserve source holder/object aliases; scalar assignment is isolated.
        return dict(self._state)

    @property
    def trace(self):
        return tuple(self._trace)

    @property
    def source_end_node(self):
        # The node last left when movement exhausted this source lane. It can
        # be an End node or another executed node with no successor.
        return self._end

    @property
    def current_source_node(self):
        return self._current

    @property
    def previous_source_node(self):
        return self._previous

    def _move_to(self, next_oid):
        """Move a completed source transition; a waiting snapshot never enters.

        AbstractEngine retains the node being left as previousNode, including
        movement to null. Null exhausts a source engine irrespective of node
        type. Guard exhaustion resets its partition, not another lane's work.
        External movement/end callbacks, manager termination and vehicle safe
        stopping are separate; this method implements none of those effects.
        """
        if (self._current is None or self._end is not None
                or next_oid is not None and (type(next_oid) is not str or next_oid not in self._source._nodes)):
            self.interrupt("source-movement-invalid")
            raise ValueError("psm-dispatch-source-movement-invalid")
        self._previous, self._current = self._current, next_oid
        self._movement_count += 1
        if next_oid is None:
            self._end = self._previous
            if self._guard_history is not None:
                try:
                    self._decisions.reset_guard_partition(self._root)
                except Exception:
                    self.interrupt("source-end-transition-failed")
                    raise

    @property
    def interrupted(self):
        return self._interrupted

    @property
    def active_async_operations(self):
        return tuple(self._async.values())

    def update_current_fields(self, updates):
        """Explicit source/UI inputs between operations, never renderer IPC."""
        if self._pending is not None or self._interrupted is not None or self._end is not None:
            raise ValueError("psm-dispatch-fields-not-idle")
        self._source._validate_fields(updates)
        self._state.update(updates)

    def advance(self, *, _prepare_after_step=False, _single_step=False):
        if self._interrupted is not None or self._end is not None:
            return None
        if self._guard_start is not None:
            raise ValueError("psm-dispatch-guard-start-activation-pending")
        if self._guard_step_pending:
            return PsmSourceLaneWait(self._current, "guard-step")
        if self._call_step_pending:
            return PsmSourceLaneWait(self._current, "call-step")
        if self._pending is not None:
            return self._pending
        # Yield at every effectful operation. Bound silent graph traversal only;
        # this does not establish a product duration or a source polling period.
        for _ in range(512):
            if self._current is None:
                return None
            oid = self._current; node = self._source._nodes[oid]; kind = node["nodeType"]
            # Original repositioning walks activated decisions, but leaves the
            # next ordinary End/jump/root node for its own engine step.
            if _prepare_after_step and kind in (1, 7, 8, 9):
                return None
            if kind == 2:
                context = self._state.get("context")
                must_terminate = context.must_terminate_cts if type(context) is PsmSourcePresentationContext else None
                snap = self._decisions.snapshot(oid, PsmRollerSourceConditions.current_state(self._state),
                                                must_terminate_cts=must_terminate)
                if snap.kind == "wait":
                    return PsmSourceLaneWait(oid, "decision")
                if snap.kind == "branch":
                    self._decisions.complete_decision_snapshot(snap)
                self._trace.append(oid); self._move_to(snap.next_oid)
                if _single_step:
                    return _SOURCE_STEP_COMPLETE
                continue
            if kind == 8:
                snap = self._guards.snapshot(oid, self._state)
                if snap.must_wait:
                    return PsmSourceLaneWait(oid, "guard")
                if self._guard_history is not None and oid == self._root:
                    self._guard_history.about_to_start(snap)
                self._trace.append(oid); self._move_to(snap.next_oid)
                if _single_step:
                    return _SOURCE_STEP_COMPLETE
                continue
            if kind == 1:
                self._trace.append(oid); self._move_to(None)
                return _SOURCE_STEP_COMPLETE if _single_step else None
            navigation = self._decisions.standard_navigation(oid)
            if kind in (7, 9):
                if navigation.leaving_decision_oid is not None:
                    self._decisions.leave_source_scope(navigation.leaving_decision_oid, origin_oid=oid)
                self._trace.append(oid); self._move_to(navigation.next_oid)
                if _single_step:
                    return _SOURCE_STEP_COMPLETE
                continue
            if kind not in _KINDS:
                raise ValueError("psm-dispatch-non-executable-source-node")
            self._pending = PsmSourceNodeOperation(oid, _KINDS[kind], self._source._calls.get(oid),
                node["shouldStartAsynchronously"], node.get("mEraseTargetId"))
            self._pending_navigation = navigation
            return self._pending
        raise ValueError("psm-dispatch-silent-step-budget")

    def record_guard_condition(self, fields, *, manager_terminated=False):
        """Record this guard's explicit current source state, also while busy.

        This is not a vehicle notification or an update of the pending call's
        frozen inputs. A coordinator must still own the complete shared model.
        """
        if self._guard_history is None or self._restart_child is not None or self._interrupted is not None:
            raise ValueError("psm-dispatch-guard-history-unavailable")
        self._source._validate_fields(fields, complete=True)
        return self._guard_history.update(fields, manager_terminated=manager_terminated)

    def prepare_guard_start(self, fields, *, main_engine_terminated, manager_terminated=False):
        """Prepare the original initial controller, before any guard branch.

        The fresh snapshot is read before the main-engine gate. Failures
        propagate; they are not false history updates or permission to start.
        """
        if type(main_engine_terminated) is not bool or type(manager_terminated) is not bool:
            raise ValueError("psm-dispatch-guard-engine-state-required")
        if (self._guard_history is None or self._restart_child is not None
                or self._interrupted is not None or self._end is not None
                or self._pending is not None or self._async or self._bound_async
                or self._current != self._root or self._trace):
            raise ValueError("psm-dispatch-initial-guard-unavailable")
        if self._guard_start is not None:
            raise ValueError("psm-dispatch-guard-start-activation-pending")
        self._source._validate_fields(fields, complete=True)
        try:
            snapshot = self._guard_history.current_snapshot(fields, manager_terminated=manager_terminated)
        except Exception:
            self.interrupt("guard-start-snapshot-error")
            raise
        if main_engine_terminated or snapshot.must_wait:
            return None
        self._guard_history.about_to_start(snapshot)
        self._guard_start = PsmSourceGuardStart(self._root, snapshot.next_oid)
        return self._guard_start

    def activate_guard_start(self, start, fields, *, dynamic_step=False):
        """Move to the selected successor, retaining a source single-step pause.

        Source node-movement callbacks and engine threads are not implemented.
        Returning true requests a later run; it executes no action itself.
        """
        if type(dynamic_step) is not bool:
            raise ValueError("psm-dispatch-guard-step-mode-required")
        if (type(start) is not PsmSourceGuardStart or start is not self._guard_start
                or self._interrupted is not None or self._end is not None
                or self._current != self._root or self._pending is not None or self._trace):
            raise ValueError("psm-dispatch-stale-or-foreign-guard-start")
        self._source._validate_fields(fields, complete=True)
        self._guard_start = None
        self._state = dict(fields)
        self._trace.append(self._root)
        self._move_to(start.next_oid)
        self._guard_step_pending = dynamic_step and self._end is None
        self._dynamic_step = dynamic_step
        return not dynamic_step and self._end is None

    def resume_guard_step(self):
        """Explicit caller run/step request after the initial source pause."""
        if (not self._guard_step_pending or self._interrupted is not None
                or self._pending is not None or self._end is not None):
            raise ValueError("psm-dispatch-guard-step-not-pending")
        self._guard_step_pending = False

    def prepare_guard_restart(self, fields, *, manager_terminated=False):
        """Select and consume one source restart edge before delayed activation.

        Active or unknown async children prevent handing the lane to a new pass.
        The cached current predicate is not enough: a recorded falling edge and
        a fresh true snapshot are both required. Preparation freezes the next
        node, not the complete shared fields. End is not safe vehicle stop.
        """
        if type(manager_terminated) is not bool:
            raise ValueError("psm-dispatch-guard-engine-state-required")
        if (self._guard_history is None or self._restart_child is not None
                or self._interrupted is not None or self._end is None or self._pending is not None
                or self._async or self._bound_async):
            raise ValueError("psm-dispatch-guard-restart-unavailable")
        if self._guard_restart is not None:
            raise ValueError("psm-dispatch-guard-activation-pending")
        self._source._validate_fields(fields, complete=True)
        try:
            snapshot = self._guard_history.take_restart_snapshot(fields,
                manager_terminated=manager_terminated, at_guard=True)
        except Exception:
            self.interrupt("guard-restart-snapshot-error")
            raise
        if snapshot is None:
            return None
        self._guard_restart = PsmSourceGuardRestart(self._root, snapshot.next_oid)
        return self._guard_restart

    def activate_guard_restart(self, restart, fields):
        """Use the exact prepared successor once, without reevaluating its guard.

        The source activator moves using the captured snapshot. Source fields
        can have changed meanwhile. No engine notification, thread scheduling
        or external movement callback is executed by this offline adapter.
        """
        if (type(restart) is not PsmSourceGuardRestart or restart is not self._guard_restart
                or self._guard_history is None or self._restart_child is not None
                or self._interrupted is not None or self._end is None or self._pending is not None
                or self._async or self._bound_async):
            raise ValueError("psm-dispatch-stale-or-foreign-guard-activation")
        self._source._validate_fields(fields, complete=True)
        # An activation failure is unknown work, not permission to replay the
        # captured transition. Validation errors above have no source effect.
        self._guard_restart = None
        try:
            lane = self._source.start(fields, root_oid=self._root)
            lane._guards = self._guards
            # The runtime model keeps the same nodes/strategies. The ended
            # guard's partition was already reset; activation preserves those
            # intervening changes unless the new pass immediately ends again.
            lane._decisions = self._decisions
            lane._guard_history = self._guard_history
            lane._dynamic_step = self._dynamic_step
            lane._trace.append(self._root)
            lane._move_to(restart.next_oid)
        except Exception:
            self.interrupt("guard-activation-failed")
            raise
        self._restart_child = lane
        return lane

    def restart_guard(self, fields, *, manager_terminated=False):
        """Immediate adapter for a caller that has no intervening source event."""
        restart = self.prepare_guard_restart(fields, manager_terminated=manager_terminated)
        return None if restart is None else self.activate_guard_restart(restart, fields)

    def _current_operation(self, operation):
        if (self._interrupted is not None or self._pending is None or operation is not self._pending):
            raise ValueError("psm-dispatch-stale-or-foreign-operation")

    def complete(self, operation, *, field_updates, execution_succeeded):
        """Acknowledge this operation's current adapter result, not job success.

        For async nodes success acknowledges startup/open, leaving a tracked
        child until finish_async. Field mappings must be supplied by a separately
        source-qualified adapter; this class does not infer formal parameters.
        """
        self._current_operation(operation)
        if execution_succeeded is not True:
            self.interrupt("node-failed-or-unknown")
            return
        if self._bound_parameters is not None:
            raise ValueError("psm-dispatch-bound-call-result-required")
        if self._cts_start_binding is not None:
            raise ValueError("psm-dispatch-owned-child-pending")
        if self._service_binding is not None:
            raise ValueError("psm-dispatch-owned-service-pending")
        if self._service_exchange is not None:
            from .piwis_psm_exchange import _FOLLOWUP
            from .piwis_psm_execution import _CALLS
            if operation.node_oid in {*_CALLS, *(oid for pair in _FOLLOWUP.values() for oid in pair)}:
                raise ValueError("psm-dispatch-owned-service-result-required")
        self._source._validate_fields(field_updates)
        self._state.update(field_updates)
        if (not operation.asynchronous and operation.kind in ("script", "cts")
                and self._parameter_return_hook is not None):
            self._parameter_return_hook(operation)
        if operation.asynchronous:
            self._async[id(operation)] = operation
        self._trace.append(operation.node_oid)
        self._move_to(self._pending_navigation.next_oid)
        self._pending = self._pending_navigation = None
        self._bound_parameters = None

    def call_parameters(self, operation):
        """Capture only explicit source IN/INOUT assignments once per operation.

        Optional unbound inputs and OUT initialization belong to the separate
        callee factory. Screen metadata can be inspected here; live screen
        binding is a different unqualified runtime mechanism.
        """
        self._current_operation(operation)
        if operation.kind not in ("script", "cts", "screen"):
            raise ValueError("psm-dispatch-embedded-call-required")
        if self._bound_parameters is None:
            bindings = self._source._call_bindings()
            values = bindings.inputs(operation.node_oid, self._state, target_oid=operation.target_oid)
            self._bound_parameters = operation, bindings, values
        if self._bound_parameters[0] is not operation:
            raise ValueError("psm-dispatch-stale-or-foreign-parameter-plan")
        return dict(self._bound_parameters[2])

    def complete_bound_call(self, operation, *, outputs, execution_succeeded):
        self._current_operation(operation)
        if operation.kind == "screen" or operation.asynchronous:
            raise ValueError("psm-dispatch-separate-async-or-screen-binding-required")
        if self._bound_parameters is None or self._bound_parameters[0] is not operation:
            raise ValueError("psm-dispatch-current-parameter-plan-required")
        if execution_succeeded is not True:
            self.complete(operation, field_updates={}, execution_succeeded=execution_succeeded)
            return
        try:
            updates = self._bound_parameters[1].outputs(operation.node_oid, outputs, target_oid=operation.target_oid)
            self._complete_parameter_plan(operation, updates)
        except Exception:
            self.interrupt("call-parameter-result-invalid-or-unknown")
            raise

    def acknowledge_bound_async_start(self, operation, *, execution_succeeded):
        self._current_operation(operation)
        if not operation.asynchronous or operation.kind != "cts":
            raise ValueError("psm-dispatch-separate-screen-or-synchronous-binding-required")
        if self._bound_parameters is None or self._bound_parameters[0] is not operation:
            raise ValueError("psm-dispatch-current-parameter-plan-required")
        plan = self._bound_parameters
        if execution_succeeded is True:
            self._complete_parameter_plan(operation, {})
            self._bound_async[id(operation)] = plan
        else:
            self.interrupt("node-failed-or-unknown")

    def _complete_parameter_plan(self, operation, updates):
        plan = self._bound_parameters
        self._bound_parameters = None
        try:
            self.complete(operation, field_updates=updates, execution_succeeded=True)
        except Exception:
            self._bound_parameters = plan
            raise

    def finish_bound_async(self, operation, *, outputs, execution_succeeded):
        if (type(operation) is not PsmSourceNodeOperation or self._interrupted is not None
                or self._async.get(id(operation)) is not operation or id(operation) not in self._bound_async):
            raise ValueError("psm-dispatch-stale-or-foreign-bound-async")
        plan = self._bound_async[id(operation)]
        if execution_succeeded is not True:
            self.interrupt("async-result-unknown")
            return
        try:
            updates = plan[1].outputs(operation.node_oid, outputs, target_oid=operation.target_oid)
            del self._bound_async[id(operation)]
            self.finish_async(operation, field_updates=updates, execution_succeeded=execution_succeeded)
        except Exception:
            self._bound_async[id(operation)] = plan
            self.interrupt("async-parameter-result-invalid-or-unknown")
            raise

    def start_cts_start(self, operation, *, source, context):
        """Enter the exact configured global wrapper at the real root call.

        Its two missing child bodies remain yielded; this does not acknowledge
        them or skip forward to initialization. Context observations are explicit
        inputs; the initial List comes from the source-qualified empty factory.
        """
        from .piwis_psm_start import PsmRollerSourceCtsStart, _PARENT
        self._current_operation(operation)
        if (type(source) is not PsmRollerSourceCtsStart or operation.node_oid != _PARENT
                or operation.target_oid != "Scc_11930430706404613" or operation.asynchronous):
            raise ValueError("psm-dispatch-cts-start-binding")
        if self._cts_start_binding is not None:
            old_operation, old_source, old_context, frame = self._cts_start_binding
            if (operation is not old_operation or source is not old_source
                    or context is not old_context):
                raise ValueError("psm-dispatch-cts-start-inputs-changed")
            return frame
        frame = source.start(self._state, context=context)
        self._cts_start_binding = operation, source, context, frame
        return frame

    def complete_cts_start(self, operation, frame):
        self._current_operation(operation)
        if self._cts_start_binding is None or frame is not self._cts_start_binding[-1]:
            raise ValueError("psm-dispatch-stale-or-foreign-child")
        updates = frame.return_to_psm_guide()
        self._cts_start_binding = None
        self.complete(operation, field_updates=updates, execution_succeeded=True)

    def apply_local_action(self, operation, *, request_parameters=None, resource_texts=None, platform_files=None):
        """Run an already source-bound own action against this lane's fields.

        MCD parameter lookup/resources/files are explicit model boundaries. The
        three reply-status actions use apply_reply_action with explicit current
        reply data. This method never fetches or sends data.
        """
        self._current_operation(operation)
        if operation.kind != "action":
            raise ValueError("psm-dispatch-own-action-required")
        actions, parameters, table, presentation = self._source._local_actions()
        oid = operation.node_oid
        if oid in table.node_ids and type(request_parameters) is not tuple:
            raise ValueError("psm-dispatch-current-parameter-lookup-required")
        if oid not in (*actions.action_ids, *actions.setup_ids, *parameters.node_ids,
                       *table.node_ids, *presentation.action_ids):
            raise ValueError("psm-dispatch-reply-action-adapter-required")
        try:
            if oid in actions.action_ids:
                state = actions.apply_action(oid, self._state)
            elif oid in actions.setup_ids:
                state = actions.apply_setup(oid, self._state)
            elif oid in parameters.node_ids:
                state = parameters.apply(oid, self._state)
            elif oid in table.node_ids:
                state = table.apply(oid, self._state, request_parameters=request_parameters)
            else:
                state = presentation.apply(oid, self._state, resource_texts=resource_texts, platform_files=platform_files)
        except (PsmSourceTableActionError, PsmSourcePresentationError) as error:
            self._interrupted = "own-action-failed"
            self._source._validate_fields(error.state)
            self._state = error.state
            raise
        except Exception:
            self._interrupted = "own-action-failed"
            raise
        try:
            self.complete(operation, field_updates=state, execution_succeeded=True)
        except Exception:
            self._interrupted = "own-action-failed"
            raise

    def apply_reply_action(self, operation, *, source, payload, values):
        """Complete an owned own-action using a matching explicit reply.

        The source reader binds exact PDU/text/configuration; the current guide
        text must already match. A mismatch interrupts without updating fields
        or falling back to previous results. Transport ownership is still an
        external client responsibility; this method does not fetch a response.
        """
        from .piwis_psm_response import PsmRollerSourceReplyActions
        self._current_operation(operation)
        if self._service_exchange is not None:
            raise ValueError("psm-dispatch-owned-service-result-required")
        if (type(source) is not PsmRollerSourceReplyActions or operation.kind != "action"
                or operation.node_oid not in source.action_ids):
            raise ValueError("psm-dispatch-reply-action-source-required")
        try:
            state = source.apply_current(operation.node_oid, self._state, payload=payload, values=values)
            self.complete(operation, field_updates=state, execution_succeeded=True)
        except Exception:
            self.interrupt("reply-action-failed-or-unknown")
            raise

    def start_service(self, operation, *, source, layer, pdr_active):
        from .piwis_psm_exchange import PsmRollerSourceExchange
        self._current_operation(operation)
        if (type(source) is not PsmRollerSourceExchange or operation.kind != "script"
                or operation.node_oid not in source.service_node_ids or operation.asynchronous
                or operation.target_oid != "Scc_XA5B83T141D2FFBF381" or self._service_exchange is not None):
            raise ValueError("psm-dispatch-current-service-source-required")
        if self._service_binding is not None:
            old_op, old_source, old_layer, old_pdr, frame = self._service_binding
            if operation is not old_op or source is not old_source or layer is not old_layer or pdr_active is not old_pdr:
                raise ValueError("psm-dispatch-service-inputs-changed")
            frame.validate_guide_inputs(self._state)
            return frame
        frame = source.start_service(operation.node_oid, self._state, layer=layer, pdr_active=pdr_active)
        self._service_binding = operation, source, layer, pdr_active, frame
        return frame

    def complete_service(self, operation, frame):
        self._current_operation(operation)
        binding = self._service_binding
        if binding is None or frame is not binding[-1]:
            raise ValueError("psm-dispatch-stale-or-foreign-service")
        try:
            updates = frame.return_to_psm_guide()
        except Exception:
            if frame.interrupted is not None or frame.source_end_reached:
                self.interrupt("service-failed-or-unknown")
            raise
        try:
            frame.validate_guide_inputs(self._state)
            self._service_binding = None
            self.complete(operation, field_updates=updates, execution_succeeded=True)
        except Exception:
            self._service_binding = binding
            self.interrupt("service-inputs-or-result-changed")
            raise
        self._service_exchange = frame, None

    def start_service_response(self, operation):
        self._current_operation(operation)
        if (self._service_exchange is None or operation.kind != "script" or operation.asynchronous
                or operation.target_oid != "Scc_X5ET4SO341EEFFBF381"):
            raise ValueError("psm-dispatch-current-service-result-required")
        service, old_response = self._service_exchange
        try:
            frame = service.start_response(operation.node_oid, self._state)
            if old_response is not None and old_response is not frame:
                raise ValueError("psm-dispatch-stale-or-foreign-response")
        except Exception:
            self.interrupt("service-result-changed")
            raise
        self._service_exchange = service, frame
        return frame

    def complete_service_response(self, operation, frame):
        self._current_operation(operation)
        exchange = self._service_exchange
        if exchange is None or frame is not exchange[1]:
            raise ValueError("psm-dispatch-stale-or-foreign-response")
        try:
            updates = frame.return_to_psm_guide()
        except Exception:
            if frame.interrupted is not None or frame.source_end_reached:
                self.interrupt("service-response-failed-or-unknown")
            raise
        try:
            if exchange[0].start_response(operation.node_oid, self._state) is not frame:
                raise ValueError("psm-dispatch-stale-or-foreign-response")
            self._service_exchange = None
            self.complete(operation, field_updates=updates, execution_succeeded=True)
        except Exception:
            self._service_exchange = exchange
            self.interrupt("service-result-changed")
            raise
        self._service_exchange = exchange

    def apply_service_reply_action(self, operation):
        self._current_operation(operation)
        exchange = self._service_exchange
        if exchange is None or exchange[1] is None or operation.kind != "action":
            raise ValueError("psm-dispatch-current-service-reply-required")
        try:
            state = exchange[1].consume_reply_action(operation.node_oid, self._state)
            self._service_exchange = None
            self.complete(operation, field_updates=state, execution_succeeded=True)
        except Exception:
            self._service_exchange = exchange
            self.interrupt("service-reply-failed-or-unknown")
            raise

    def finish_async(self, operation, *, field_updates, execution_succeeded):
        """Accept only this lane's tracked child, without moving the caller.

        Child return/output and screen close are explicit adapter observations;
        erase/start requests alone cannot remove the outstanding child. A late
        return after interruption cannot modify current state.
        """
        if (type(operation) is not PsmSourceNodeOperation or self._interrupted is not None
                or self._async.get(id(operation)) is not operation):
            raise ValueError("psm-dispatch-stale-or-foreign-async-operation")
        if id(operation) in self._bound_async:
            raise ValueError("psm-dispatch-bound-async-result-required")
        if execution_succeeded is not True:
            self.interrupt("async-result-unknown")
            return
        self._source._validate_fields(field_updates)
        self._state.update(field_updates)
        if operation.kind in ("script", "cts") and self._parameter_return_hook is not None:
            self._parameter_return_hook(operation)
        del self._async[id(operation)]

    def interrupt(self, reason):
        if type(reason) is not str or not reason:
            raise ValueError("psm-dispatch-interruption-reason")
        self._interrupted = reason
        if self._cts_start_binding is not None:
            self._cts_start_binding[-1].interrupt()
        if self._service_binding is not None:
            self._service_binding[-1].interrupt()
        if self._service_exchange is not None:
            service, response = self._service_exchange
            service.interrupt()
            if response is not None:
                response.interrupt()


class PsmSourceExecutionGroup:
    """One explicit shared guide model for its main lane and nine guards.

    Source action/parameter/return evaluations are serialized here; prepared
    external calls return to their caller and hold no lock while waiting.
    Completed local steps notify after source repositioning, as in
    NodeSnapshot.executeAndStep. External model notifications remain explicit,
    not inferred from arbitrary field writes. Native callbacks, mutable-object
    synchronization, actual engine threads and safe vehicle stopping are not
    implemented. This class is neither a registered job nor a transport client.
    """
    _METHODS = frozenset((
        "complete", "call_parameters", "complete_bound_call", "acknowledge_bound_async_start",
        "finish_bound_async", "start_cts_start", "complete_cts_start", "apply_local_action",
        "apply_reply_action", "start_service", "complete_service", "start_service_response",
        "complete_service_response", "apply_service_reply_action", "finish_async",
    ))

    def __init__(self, source: PsmRollerSourceDispatch, fields: dict):
        from threading import RLock
        if type(source) is not PsmRollerSourceDispatch:
            raise ValueError("psm-group-source-required")
        source._validate_fields(fields, complete=True)
        guards = tuple(oid for oid, node in source._nodes.items() if node["nodeType"] == 8)
        if (len(guards) != 9 or source._nodes[source._root]["nodeType"] != 9
                or any(n.get("isIgnored", True) or n.get("ignoreCodeMutex", True)
                       for n in source._nodes.values())):
            raise ValueError("psm-group-source-root-shape")
        self._source, self._fields, self._lock = source, dict(fields), RLock()
        self._guards, self._root = guards, source._root
        self._lanes = {oid: source.start(self._fields, root_oid=oid) for oid in (*guards, self._root)}
        self._decisions = self._lanes[self._root]._decisions
        self._guard_events = {oid: PsmSourceEventGate() for oid in guards}
        self._decision_events = {oid: PsmSourceEventGate() for oid, node in source._nodes.items()
                                 if node["nodeType"] == 2}
        for lane in self._lanes.values():
            lane._state = self._fields
            lane._decisions = self._decisions
            # EventMutex belongs to a guide node, not an engine or a replaced
            # NextStrategy. Preserve that identity across all source lanes.
            lane._guards._gates = self._guard_events
            lane._decisions._events = self._decision_events
        self._owned = {}
        self._returns = PsmSourceReturnMap(self.root_ids)
        self._guard_restarts = {}
        self._guard_starts = {}
        self._interrupted = None
        self._failure = None
        self._pending_model_changes = {}
        self._active_model_changes = {}

    @property
    def root_ids(self):
        # Identity order only; not a claim about original engine thread order.
        return (*self._guards, self._root)

    @property
    def fields(self):
        with self._lock:
            return dict(self._fields)  # Keep the original holder/list aliases.

    @property
    def status(self):
        with self._lock:
            return dict(interrupted=self._interrupted, owned_operations=len(self._owned),
                        source_positions={oid: dict(current=lane.current_source_node,
                                                    previous=lane.previous_source_node)
                                          for oid, lane in self._lanes.items()},
                        source_failure=None if self._failure is None else dict(vars(self._failure)),
                        pending_model_change_roots=tuple(oid for oid in self.root_ids
                                                        if oid in self._pending_model_changes),
                        active_model_change_roots=tuple(oid for oid in self.root_ids
                                                       if oid in self._active_model_changes),
                        owned_guard_restarts=len(self._guard_restarts),
                        owned_guard_starts=len(self._guard_starts),
                        guard_step_roots=tuple(oid for oid, lane in self._lanes.items()
                                               if lane._guard_step_pending),
                        call_step_roots=tuple(oid for oid, lane in self._lanes.items()
                                              if lane._call_step_pending),
                        source_dynamic_step_roots=tuple(oid for oid, lane in self._lanes.items()
                                                       if lane._dynamic_step),
                        source_end_roots=tuple(oid for oid, lane in self._lanes.items()
                                               if lane.source_end_node is not None))

    def _lane(self, root_oid):
        if type(root_oid) is not str or root_oid not in self._lanes:
            raise ValueError("psm-group-root-unknown")
        if self._interrupted is not None:
            raise ValueError("psm-group-interrupted")
        return self._lanes[root_oid]

    def _fail_lane(self, root_oid, lane, phase, error=None, *, reason=None, node_oid=None):
        """Record the first source failure and freeze this local execution group.

        The original manager records an engine exception and notifies its
        external controller; that notification does not itself terminate a
        sequence. This project wrapper has no qualified error-resume client,
        so failure freezes local dispatch without claiming a safe vehicle stop.
        No raw exception message, field values or source stack is retained.
        """
        reason = self._interrupted or reason or lane.interrupted or "source-execution-failed"
        if self._failure is None:
            self._failure = PsmSourceExecutionFailure(root_oid,
                (lane._current if lane._current is not None else lane._previous) if node_oid is None else node_oid,
                phase, reason,
                None if error is None else type(error).__name__)
        self.interrupt(reason)

    def update_fields(self, updates):
        """Explicit current source/UI observations; not a returned call result."""
        with self._lock:
            if self._interrupted is not None:
                raise ValueError("psm-group-interrupted")
            self._source._validate_fields(updates)
            self._fields.update(updates)

    def notify_data_model_changed(self, *, origin_root_oid=None):
        """Update guards and enqueue source model events, without waking threads.

        Guard history is updated on every notification, even while busy. Its
        current node controls event admission. A main-engine origin excludes
        itself, as in TSManager.eventDataModelMayHaveChangedDueTo. A condition
        guard origin includes itself. An omitted origin notifies all lanes.
        This neither acknowledges an operation nor runs the separate async
        handler/listener registry callbacks, node movement or engine threads.
        """
        with self._lock:
            if self._interrupted is not None:
                raise ValueError("psm-group-interrupted")
            if origin_root_oid is not None:
                self._lane(origin_root_oid)
            observations = {}
            for oid in self._guards:
                lane = self._lanes[oid]
                try:
                    observations[oid] = lane.record_guard_condition(self._fields)
                    current = oid if lane.source_end_node is not None else lane._current
                    kind = self._source._nodes[current]["nodeType"] if current is not None else None
                    admitted = (lane._guards.notify_data_model_changed(current) if kind == 8
                                else self._decision_events[current].request() if kind == 2
                                else current is None)
                    if admitted:
                        self._publish_model_change(oid)
                except Exception as error:
                    self._fail_lane(oid, lane, "notify-data-model-changed", error,
                                    reason="source-notification-failed")
                    raise
            if origin_root_oid != self._root:
                try:
                    self._publish_model_change(self._root)
                except Exception as error:
                    self._fail_lane(self._root, self._lanes[self._root], "notify-data-model-changed", error,
                                    reason="source-notification-failed")
                    raise
            return observations

    def _publish_model_change(self, root_oid):
        # EngineEvent.DMMHC is singular only among queued events. Once taken,
        # another notification can queue a distinct event during its handling.
        if root_oid not in self._pending_model_changes:
            self._pending_model_changes[root_oid] = PsmSourceModelChange(root_oid)

    def take_model_change(self, root_oid):
        with self._lock:
            self._lane(root_oid)
            if root_oid in self._active_model_changes:
                raise ValueError("psm-group-model-change-in-progress")
            event = self._pending_model_changes.pop(root_oid, None)
            if event is not None:
                self._active_model_changes[root_oid] = event
            return event

    def complete_model_change(self, root_oid, event, *, handled):
        """Acknowledge local notification handling, never an ECU/job outcome."""
        with self._lock:
            lane = self._lane(root_oid)
            if (type(event) is not PsmSourceModelChange
                    or self._active_model_changes.get(root_oid) is not event):
                raise ValueError("psm-group-stale-or-foreign-model-change")
            if type(handled) is not bool:
                raise ValueError("psm-group-model-change-result-required")
            if not handled:
                self._fail_lane(root_oid, lane, "process-model-change",
                                reason="model-change-handler-unknown")
                return
            del self._active_model_changes[root_oid]

    def dispatch_model_change(self, root_oid):
        """Handle one queued model event using current source fields/position.

        Eligible waiting decisions/guards can yield an owned next operation;
        this never executes that operation. Prepared activations and unresolved
        async guard children defer delivery. Actual threads, breakpoints and
        external run/step permission callbacks remain outside this adapter.
        """
        with self._lock:
            lane = self._lane(root_oid)
            if (lane._guard_start is not None or lane._guard_restart is not None
                    or lane.source_end_node is not None and root_oid in self._guards
                        and lane.active_async_operations):
                return None
            event = self.take_model_change(root_oid)
            if event is None:
                return None
            try:
                current = root_oid if lane.source_end_node is not None and root_oid in self._guards else lane._current
                kind = self._source._nodes[current]["nodeType"] if current is not None else None
                eligible = lane._pending is None and not lane._guard_step_pending and not lane._call_step_pending
                if root_oid == self._root:
                    eligible = (eligible and lane.source_end_node is None and bool(lane._trace) and kind == 2)
                    if eligible:
                        eligible = self._decision_events[current].request()
                        if eligible:
                            self._decision_events[current].consume()
                else:
                    eligible = eligible and kind in (2, 8)
                result = self.advance(root_oid) if eligible else None
            except Exception as error:
                self._fail_lane(root_oid, lane, "process-model-change", error,
                                reason="source-model-change-failed")
                raise
            self.complete_model_change(root_oid, event, handled=True)
            return result

    def advance(self, root_oid):
        with self._lock:
            lane = self._lane(root_oid)
            if (root_oid in self._guards and lane._current == root_oid
                    and not lane._trace and lane.source_end_node is None):
                start = self.prepare_guard_start(root_oid)
                if start is None:
                    return PsmSourceLaneWait(root_oid, "guard")
                self.activate_guard_start(root_oid, start, dynamic_step=lane._dynamic_step)
            if lane.source_end_node is not None and root_oid in self._guards:
                if lane.active_async_operations:
                    return None  # End does not prove an async child has returned.
                restart = self.prepare_guard_restart(root_oid)
                if restart is None:
                    return None
                self.activate_guard_restart(root_oid, restart)
                lane = self._lanes[root_oid]
            for _ in range(512):
                try:
                    result = lane.advance(_single_step=True)
                    if result is _SOURCE_STEP_COMPLETE:
                        self._after_source_step(root_oid, lane)
                        if lane.source_end_node is not None:
                            return None
                        continue
                    self._own_operation(root_oid, lane, result)
                    return result
                except Exception as error:
                    self._fail_lane(root_oid, lane, "advance", error, reason="source-advance-failed")
                    raise
            error = ValueError("psm-dispatch-structural-step-budget")
            self._fail_lane(root_oid, lane, "advance", error, reason="source-advance-failed")
            raise error

    def _own_operation(self, root_oid, lane, result):
        if type(result) is PsmSourceNodeOperation:
            old = self._owned.get(id(result))
            if old is not None and (old[0] != root_oid or old[1] is not lane or old[2] is not result):
                raise ValueError("psm-group-operation-owner-corrupt")
            self._owned[id(result)] = root_oid, lane, result

    def _after_source_step(self, root_oid, lane):
        """Prepare the next source snapshot, then notify without running it.

        A guard whose completed step immediately exhausted the lane still sends
        DMMHC. A main lane at that point does not. An activated decision step
        nested in repositioning has the same notification on its return; those
        unwind at the final source position. If a nested step exhausts a guard,
        only that last step notifies. Next End/jump/root nodes stay unexecuted.
        Guard activation uses moveLoudlyToNextNode rather than executeAndStep,
        so initial/restart handoffs do not enter this hook. Embedded call/async/
        screen callbacks and external UI changes remain separate.
        """
        if lane.source_end_node is not None:
            if root_oid in self._guards:
                self.notify_data_model_changed(origin_root_oid=root_oid)
            return
        movement_before = lane._movement_count
        result = lane.advance(_prepare_after_step=True)
        self._own_operation(root_oid, lane, result)
        if lane.source_end_node is not None:
            if root_oid in self._guards:
                self.notify_data_model_changed(origin_root_oid=root_oid)
            return
        for _ in range(1 + lane._movement_count - movement_before):
            self.notify_data_model_changed(origin_root_oid=root_oid)

    def _after_source_call_return(self, root_oid, lane):
        """Reposition a synchronous returned call without an outer step event.

        Callpoint already notified all engines after passing OUT parameters.
        repositionSilentAfterEmbeddedCallReturn then prepares the next source
        snapshot. Only executed nested decisions have calculation-step events.
        Async returns never enter this movement path.
        """
        if lane.source_end_node is not None:
            return
        before = lane._movement_count
        result = lane.advance(_prepare_after_step=True)
        self._own_operation(root_oid, lane, result)
        steps = lane._movement_count - before
        if lane.source_end_node is not None:
            if steps and root_oid in self._guards:
                self.notify_data_model_changed(origin_root_oid=root_oid)
            return
        for _ in range(steps):
            self.notify_data_model_changed(origin_root_oid=root_oid)

    def _adopt_shared_state(self, root_oid, lane, operation):
        if lane._state is not self._fields:
            try:
                self._source._validate_fields(lane._state, complete=True)
            except Exception as error:
                self._fail_lane(root_oid, lane, "adopt-shared-state", error,
                                reason="shared-source-state-invalid", node_oid=operation.node_oid)
                raise
            self._fields.clear()
            self._fields.update(lane._state)
            lane._state = self._fields

    def _source_parameters_returned(self, root_oid, lane, operation, packet):
        """Current owned OUT/scalar values become visible before movement.

        Mirrors Callpoint's eventIntermediateResultsSent: no engine origin is
        excluded. This is not a child startup acknowledgement or job success.
        External async-handler/listener callbacks remain unimplemented.
        """
        owned = self._owned.get(id(operation))
        if owned is None or owned[0] != root_oid or owned[1] is not lane or owned[2] is not operation:
            raise ValueError("psm-group-stale-parameter-return")
        self._adopt_shared_state(root_oid, lane, operation)
        try:
            if packet is not None and not operation.asynchronous:
                self._returns.copy_return(root_oid, packet)
            self.notify_data_model_changed()
        except Exception as error:
            self._fail_lane(root_oid, lane, "parameters-returned", error,
                            reason="source-return-notification-failed", node_oid=operation.node_oid)
            raise

    def prepare_guard_start(self, root_oid):
        with self._lock:
            lane = self._lane(root_oid)
            if root_oid not in self._guards:
                raise ValueError("psm-group-guard-root-required")
            # Original MainEngine.reachedEndOfTS enters TERMINATED before
            # ending its callpoint or notifying the manager. This local source
            # end gates new initial guards, not job success or safe stopping.
            try:
                start = lane.prepare_guard_start(self._fields,
                    main_engine_terminated=self._lanes[self._root].source_end_node is not None)
            except Exception as error:
                if lane.interrupted is not None:
                    self._fail_lane(root_oid, lane, "prepare-guard-start", error)
                raise
            if start is not None:
                self._guard_starts[id(start)] = root_oid, lane, start
            return start

    def activate_guard_start(self, root_oid, start, *, dynamic_step=False):
        with self._lock:
            lane = self._lane(root_oid)
            owned = self._guard_starts.get(id(start))
            if (type(start) is not PsmSourceGuardStart or owned is None
                    or owned[0] != root_oid or owned[1] is not lane or owned[2] is not start):
                raise ValueError("psm-group-stale-or-foreign-guard-start")
            should_run = lane.activate_guard_start(start, self._fields, dynamic_step=dynamic_step)
            lane._state = self._fields
            del self._guard_starts[id(start)]
            return should_run

    def resume_guard_step(self, root_oid):
        with self._lock:
            self._lane(root_oid).resume_guard_step()

    def set_source_dynamic_step(self, root_oid, *, enabled):
        """Observe the source engine mode; does not grant thread/run permission."""
        with self._lock:
            lane = self._lane(root_oid)
            if type(enabled) is not bool:
                raise ValueError('psm-group-source-mode-required')
            lane._dynamic_step = enabled

    def resume_source_call_step(self, root_oid):
        """Explicitly release a returned-call pause without executing a node.

        Actual engine-thread run/step scheduling and external permissions are
        separate. Changing a mode observation alone does not release this gate.
        """
        with self._lock:
            lane = self._lane(root_oid)
            if not lane._call_step_pending or lane.source_end_node is not None:
                raise ValueError('psm-group-source-call-step-not-pending')
            lane._call_step_pending = False

    def prepare_guard_restart(self, root_oid):
        """Prepare a guard handoff while holding the shared source-model lock.

        A caller handling intervening source notifications must explicitly
        activate the returned object later. This is not a manager event loop.
        """
        with self._lock:
            lane = self._lane(root_oid)
            if root_oid not in self._guards:
                raise ValueError("psm-group-guard-root-required")
            try:
                restart = lane.prepare_guard_restart(self._fields)
            except Exception as error:
                if lane.interrupted is not None:
                    self._fail_lane(root_oid, lane, "prepare-guard-restart", error)
                raise
            if restart is not None:
                self._guard_restarts[id(restart)] = root_oid, lane, restart
            return restart

    def activate_guard_restart(self, root_oid, restart):
        with self._lock:
            lane = self._lane(root_oid)
            owned = self._guard_restarts.get(id(restart))
            if (type(restart) is not PsmSourceGuardRestart or owned is None
                    or owned[0] != root_oid or owned[1] is not lane or owned[2] is not restart):
                raise ValueError("psm-group-stale-or-foreign-guard-activation")
            try:
                replacement = lane.activate_guard_restart(restart, self._fields)
            except Exception as error:
                if lane.interrupted is not None:
                    self._fail_lane(root_oid, lane, "activate-guard-restart", error,
                                    node_oid=restart.root_oid)
                raise
            replacement._state = self._fields
            self._lanes[root_oid] = replacement
            del self._guard_restarts[id(restart)]

    def source_return_values(self, root_oid):
        """Inspect the last framework holder without creating or clearing one.

        This remains readable after a local freeze. A snapshot does not prove
        freshness for another operation, ECU reply success or safe stopping.
        """
        with self._lock:
            value = self._returns.peek(root_oid)
            return None if value is None else value.snapshot()

    def evaluate_source_end_return(self, root_oid, end_node_oid):
        """Evaluate a reached, retained End description against its own holder.

        All 23 descriptions in this pinned guide leave parmName and the string
        resource unset. EndNodeDescriptionRe/MutexCodeExecutor therefore return
        the engine's last holder unchanged, lazily creating a dummy if absent.
        A different node with a null successor has no End description. Guard
        movement/restart does not implicitly evaluate these descriptions.

        This explicit read neither acknowledges an async child nor propagates
        anything to a caller, terminates a manager or declares vehicle success.
        The returned snapshot is immutable; event/exception references retain
        the same source aliases as the existing return holder.
        """
        with self._lock:
            lane = self._lane(root_oid)
            node = self._source._nodes.get(end_node_oid) if type(end_node_oid) is str else None
            description = self._source._end_descriptions.get(end_node_oid) if node else None
            if (node is None or node.get('nodeType') != 1 or description is None
                    or node.get('structuralRootOID') != root_oid
                    or lane.source_end_node != end_node_oid or lane.current_source_node is not None
                    or lane._pending is not None):
                raise ValueError('psm-group-reached-owned-end-required')
            if description.get('parmName') is not None or description.get('stringResourceOID') is not None:
                raise ValueError('psm-group-end-expression-unqualified')
            return self._returns.last(root_oid).snapshot()

    def prepare_source_return_values(self, root_oid, operation):
        """Prepare the source's lazy holder for an owned embedded call.

        A default dummy zero is a placeholder. Reading/preparing it does not
        acknowledge this call or establish a successful result.
        """
        with self._lock:
            lane = self._lane(root_oid)
            owned = self._owned.get(id(operation))
            if (type(operation) is not PsmSourceNodeOperation or owned is None
                    or owned[0] != root_oid or owned[1] is not lane or owned[2] is not operation
                    or lane._pending is not operation
                    or operation.kind not in ("script", "cts")):
                raise ValueError("psm-group-owned-return-call-required")
            return self._returns.last(root_oid).snapshot()

    def invoke(self, root_oid, operation, method, *, source_return_values=None,
               source_handback=None, **arguments):
        """Apply one existing source adapter to its exact current owner.

        Waiting for an external result happens outside this method. Complete
        return bindings update only their declared output fields, so another
        lane's newer fields survive. No arbitrary callback or method is accepted.
        An explicit framework return packet needs a prepared synchronous holder
        and updates it only on confirmed completion. Async completion still
        merges formal OUT fields but skips the scalar packet, like Callpoint.
        """
        with self._lock:
            lane = self._lane(root_oid)
            if type(method) is not str or method not in self._METHODS:
                raise ValueError("psm-group-method-not-allowed")
            owned = self._owned.get(id(operation))
            if (type(operation) is not PsmSourceNodeOperation or owned is None
                    or owned[0] != root_oid or owned[1] is not lane or owned[2] is not operation):
                raise ValueError("psm-group-stale-or-foreign-operation")
            if (lane._call_step_pending and method not in ('finish_async', 'finish_bound_async')):
                raise ValueError('psm-group-source-call-step-paused')
            if source_handback is not None and (type(source_handback) is not PsmSourceCallHandback
                    or operation.kind not in ('script', 'cts') or operation.asynchronous
                    or method not in ('complete', 'complete_bound_call', 'complete_cts_start',
                                      'complete_service', 'complete_service_response')):
                raise ValueError('psm-group-source-handback-not-a-sync-return')
            if source_return_values is not None:
                finishing_async = method in ("finish_async", "finish_bound_async")
                if (type(source_return_values) is not PsmSourceReturnSnapshot
                        or operation.kind not in ("script", "cts")
                        or method not in ("complete", "complete_bound_call", "finish_async", "finish_bound_async")
                        or operation.asynchronous is not finishing_async):
                    raise ValueError("psm-group-source-return-result-invalid")
                if not operation.asynchronous and self._returns.peek(root_oid) is None:
                    raise ValueError("psm-group-source-return-holder-not-prepared")
            failure = None
            prior_return_hook = lane._parameter_return_hook
            lane._parameter_return_hook = lambda current: self._source_parameters_returned(
                root_oid, lane, current, source_return_values)
            try:
                return getattr(lane, method)(operation, **arguments)
            except Exception as error:
                failure = error
                raise
            finally:
                lane._parameter_return_hook = prior_return_hook
                # Own source actions can return a replacement full state, also
                # on a retained partial-write exception. Keep shared identity.
                self._adopt_shared_state(root_oid, lane, operation)
                if lane.interrupted is not None:
                    self._fail_lane(root_oid, lane, method, failure, node_oid=operation.node_oid)
                elif lane._pending is not operation and lane._async.get(id(operation)) is not operation:
                    self._owned.pop(id(operation), None)
                    if failure is None and operation.kind == "action" and not operation.asynchronous:
                        try:
                            self._after_source_step(root_oid, lane)
                        except Exception as error:
                            self._fail_lane(root_oid, lane, "after-calculation", error,
                                            reason="source-calculation-notification-failed")
                            raise
                    elif failure is None and operation.kind in ("script", "cts") and not operation.asynchronous:
                        try:
                            self._after_source_call_return(root_oid, lane)
                        except Exception as error:
                            self._fail_lane(root_oid, lane, "after-call-return", error,
                                            reason="source-call-return-reposition-failed")
                            raise
                        try:
                            mode = source_handback if source_handback is not None else PsmSourceCallHandback()
                            lane._dynamic_step = mode.resolve_dynamic_step(lane._dynamic_step)
                            lane._call_step_pending = lane._dynamic_step and lane.source_end_node is None
                        except Exception as error:
                            self._fail_lane(root_oid, lane, 'call-handback', error,
                                            reason='source-call-handback-failed')
                            raise

    def interrupt(self, reason):
        if type(reason) is not str or not reason:
            raise ValueError("psm-group-interruption-reason-required")
        with self._lock:
            if self._interrupted is None:
                self._interrupted = reason
            for lane in self._lanes.values():
                lane.interrupt(self._interrupted)
            # Outstanding operations, guard activations and pending/active
            # model events remain owned; interruption cannot turn into replay.
