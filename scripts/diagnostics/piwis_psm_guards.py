"""Pinned PSM guard waiting and event consumption, without engine dispatch.

Normal guard snapshots consume a pending data-model event before evaluating
the current source predicate. Manager termination waits without consuming it.
The original history pass catches Exception as false, unlike normal evaluation;
its failure is retained explicitly here and cannot become a ready snapshot.
Ready describes only a trigger, never successful node/vehicle execution.
"""
from __future__ import annotations

from dataclasses import dataclass

from .piwis_psm_decisions import PsmSourceEventGate
from .piwis_psm_flow import PsmRollerSourceActions, inspect_psm_flow
from .piwis_psm_presentation import PsmRollerSourcePresentation


@dataclass(frozen=True)
class PsmSourceGuardSnapshot:
    node_oid: str
    must_wait: bool
    next_oid: str | None


@dataclass(frozen=True)
class PsmSourceGuardHistory:
    node_oid: str
    condition_true: bool
    evaluation_error: str | None = None


class PsmRollerSourceGuards:
    def __init__(self, workflow: bytes, node_runtime: bytes):
        model = inspect_psm_flow(workflow, node_runtime)
        self._configure(model["model"], PsmRollerSourceActions(workflow, node_runtime),
                        PsmRollerSourcePresentation(workflow, node_runtime))

    def _configure(self, model, actions, presentation):
        nodes = {node["oid"]: node for node in model["nodes"]}
        self._nodes = {oid: dict(node) for oid, node in nodes.items() if node["nodeType"] == 8}
        self._actions, self._presentation = actions, presentation
        self._state_ids = frozenset(actions.trigger_ids)
        self._ui_ids = frozenset(presentation.trigger_ids)
        if (self._state_ids & self._ui_ids or self._state_ids | self._ui_ids != set(self._nodes)
                or any(n["oidNext"] is not None and n["oidNext"] not in nodes for n in self._nodes.values())):
            raise ValueError("psm-guard-source-coverage-or-next")
        self._gates = {oid: PsmSourceEventGate() for oid in self._nodes}

    @property
    def guard_ids(self):
        return tuple(self._nodes)

    def _gate(self, node_oid):
        if type(node_oid) is not str or node_oid not in self._nodes:
            raise ValueError("psm-guard-node-unknown")
        return self._gates[node_oid]

    def notify_data_model_changed(self, node_oid):
        """Coalesce this source guard's event; never run a callback or thread."""
        return self._gate(node_oid).request()

    def consume_data_model_changed(self, node_oid):
        return self._gate(node_oid).consume()

    def _evaluate_current(self, node_oid, fields, manager_terminated):
        gate = self._gate(node_oid)
        if type(manager_terminated) is not bool:
            raise ValueError("psm-guard-manager-state-required")
        if manager_terminated:
            return False
        gate.consume()
        reader = self._actions if node_oid in self._state_ids else self._presentation
        result = reader.evaluate_trigger(node_oid, fields)
        if type(result) is not bool:
            raise ValueError("psm-guard-source-predicate-type")
        return result

    def snapshot(self, node_oid, fields, *, manager_terminated=False):
        """Apply NextStrategyGuard, retaining exceptions from current evaluation.

        The original guard uses its direct structuralNext after a true result;
        it does not invoke the standard strategy's enclosing-scope EXIT logic.
        No condition value is cached across snapshots.
        """
        result = self._evaluate_current(node_oid, fields, manager_terminated)
        return PsmSourceGuardSnapshot(node_oid, not result, self._nodes[node_oid]["oidNext"] if result else None)

    def condition_history_update(self, node_oid, fields, *, manager_terminated=False):
        """Return current history-pass truth, preserving its caught failure.

        Invalid node/manager arguments are project API errors, outside the
        original predicate catch. KeyboardInterrupt/SystemExit remain uncaught.
        """
        self._gate(node_oid)
        if type(manager_terminated) is not bool:
            raise ValueError("psm-guard-manager-state-required")
        try:
            result = self._evaluate_current(node_oid, fields, manager_terminated)
        except Exception as error:
            return PsmSourceGuardHistory(node_oid, False, type(error).__name__)
        return PsmSourceGuardHistory(node_oid, result)


class PsmSourceGuardRestartHistory:
    """ConditionHistory and GuardControllerRestart, with explicit source inputs.

    update records edges; a fresh restart snapshot only evaluates the predicate
    and does not update edge history. about_to_start consumes the recorded edge
    before the delayed activator runs. This is not an engine thread, manager
    mutex, vehicle retry permission or a successful/safely stopped routine.
    """
    def __init__(self, guards: PsmRollerSourceGuards, node_oid: str):
        from threading import RLock
        if type(guards) is not PsmRollerSourceGuards:
            raise ValueError("psm-guard-history-source-required")
        guards._gate(node_oid)
        self._guards, self.node_oid = guards, node_oid
        self._last = self._went_false = False
        self._updates = self._triggers = 0
        self._lock = RLock()

    @property
    def state(self):
        with self._lock:
            return dict(last_condition_read=self._last, value_went_false=self._went_false,
                        updates=self._updates, triggers=self._triggers)

    @staticmethod
    def _increment(value):
        return (value + 1 + 2**31) % 2**32 - 2**31

    def update(self, fields, *, manager_terminated=False):
        if type(manager_terminated) is not bool:
            raise ValueError("psm-guard-manager-state-required")
        with self._lock:
            self._updates = self._increment(self._updates)
            result = self._guards.condition_history_update(self.node_oid, fields,
                                                           manager_terminated=manager_terminated)
            if self._last and not result.condition_true:
                self._went_false = True
            self._last = result.condition_true
            if result.condition_true:
                self._triggers = self._increment(self._triggers)
            return result

    def cached_snapshot(self):
        with self._lock:
            # Unlike a waiting normal guard snapshot, the original cached
            # history snapshot retains structuralNext even while mustWait.
            return PsmSourceGuardSnapshot(self.node_oid, not self._last,
                                          self._guards._nodes[self.node_oid]["oidNext"])

    def current_snapshot(self, fields, *, manager_terminated=False):
        with self._lock:
            # RTGuard.conditionHistorySnapshot delegates directly to the normal
            # strategy snapshot. Only the separate history-update path catches
            # predicate exceptions and records false; current snapshot failures
            # must propagate without changing the cached edge/history.
            return self._guards.snapshot(self.node_oid, fields,
                                         manager_terminated=manager_terminated)

    def about_to_start(self, snapshot):
        if (type(snapshot) is not PsmSourceGuardSnapshot or snapshot.node_oid != self.node_oid
                or type(snapshot.must_wait) is not bool):
            raise ValueError("psm-guard-history-snapshot-mismatch")
        with self._lock:
            self._last = not snapshot.must_wait
            self._went_false = False

    def take_restart_snapshot(self, fields, *, manager_terminated, at_guard):
        if type(manager_terminated) is not bool or type(at_guard) is not bool:
            raise ValueError("psm-guard-restart-engine-state-required")
        with self._lock:
            # GuardControllerRestart evaluates current condition before checking
            # manager/current-node gates. Outer GuardEngine has separate gates.
            snapshot = self.current_snapshot(fields, manager_terminated=manager_terminated)
            if manager_terminated or not at_guard or snapshot.must_wait or not self._went_false:
                return None
            self.about_to_start(snapshot)
            return snapshot
