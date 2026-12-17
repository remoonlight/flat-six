"""PSM's retained decision-strategy snapshots and event coalescing, offline.

Only its non-structural decision modes 1 and 3 are supported. A wait snapshot
has no successor; it is not completion or safe stopping. Explicit scope exit
resets the retained parent chain. Structural traversal, fork/join, framework
callbacks and engine threads are separate.
"""
from __future__ import annotations

from dataclasses import dataclass
from threading import Lock

from .piwis_psm_flow import PsmRollerSourceConditions, inspect_psm_flow
from .piwis_psm_navigation import PsmRollerSourceNavigation


class PsmSourceEventGate:
    """EventMutex's two-flag coalescing, with each operation serialized.

    False from request means an evaluation was already requested. consume
    clears both flags and reports either pending flag, including requests
    received before consumption. This neither waits nor invokes callbacks.
    """

    def __init__(self):
        self._changed = False
        self._subsequently_requested = False
        self._lock = Lock()

    def request(self) -> bool:
        with self._lock:
            if not self._changed:
                self._changed = True
                self._subsequently_requested = False
                return True
            self._subsequently_requested = True
            return False

    def consume(self) -> bool:
        with self._lock:
            changed = self._changed or self._subsequently_requested
            self._changed = self._subsequently_requested = False
            return changed


@dataclass(frozen=True, eq=False)
class PsmSourceDecisionSnapshot:
    decision_oid: str
    kind: str
    condition_oid: str | None = None
    next_oid: str | None = None
    index: int | None = None
    rearmed_decisions: tuple[str, ...] = ()


class PsmRollerSourceDecisions:
    def __init__(self, workflow: bytes, node_runtime: bytes, *, experimental_snapshot_fix: bool):
        if type(experimental_snapshot_fix) is not bool:
            raise ValueError("psm-decision-runtime-setting-required")
        model = inspect_psm_flow(workflow, node_runtime)
        self.conditions = PsmRollerSourceConditions(workflow, node_runtime)
        self._modes = {}
        for node in model["model"]["nodes"]:
            if node["nodeType"] == 2:
                if node["decisionType"] not in (1, 3):
                    raise ValueError("psm-decision-mode-unsupported")
                self._modes[node["oid"]] = node["decisionType"]
        if set(self._modes) != set(self.conditions.decision_ids):
            raise ValueError("psm-decision-source-roots-unmatched")
        nodes = model["model"]["nodes"]
        scopes = model["model"]["conditionScopes"]
        if len(scopes) != len(nodes):
            raise ValueError("psm-decision-source-scope-count")
        owners = {condition: sequence[0] for sequence in model["model"]["decisionNodeSequences"]
                  for condition in sequence[1:]}
        self._nodes = {node["oid"]: node for node in nodes}
        roots = {node["oid"] for node in nodes if node["nodeType"] in (8, 9)}
        if (not roots or any(node.get("structuralRootOID") not in roots for node in nodes)
                or any(self._nodes[root]["structuralRootOID"] != root for root in roots)):
            raise ValueError("psm-decision-source-partition-unmatched")
        self._partition_decisions = {
            root: tuple(oid for oid in self._modes if self._nodes[oid]["structuralRootOID"] == root)
            for root in roots}
        self._parents = {}
        for node, scope in zip(nodes, scopes):
            if node["nodeType"] == 7 and node["mRecursiveResetDecisionsIfNeeded"] is not True:
                # RTDecision's nonrecursive-jump exception needs destination
                # object/scope identity. Neither retained PSM jump uses it.
                raise ValueError("psm-decision-nonrecursive-jump-unsupported")
            if node["oid"] in self._modes:
                if scope is not None and scope not in owners:
                    raise ValueError("psm-decision-source-parent-missing")
                self._parents[node["oid"]] = owners.get(scope)
        for oid in self._parents:
            seen = set()
            while oid is not None:
                if oid in seen:
                    raise ValueError("psm-decision-source-scope-cycle")
                seen.add(oid)
                oid = self._parents[oid]
        self._fix = experimental_snapshot_fix
        self._last = {oid: -1 for oid in self._modes}
        self._pending = {}
        self._events = {oid: PsmSourceEventGate() for oid in self._modes}
        self._navigation = PsmRollerSourceNavigation._from_model(model["model"])

    @property
    def decision_ids(self):
        return tuple(self._modes)

    def notify_data_model_changed(self, node_oid):
        if type(node_oid) is not str or node_oid not in self._modes:
            raise ValueError("psm-decision-node-unsupported")
        return self._events[node_oid].request()

    def consume_data_model_changed(self, node_oid):
        if type(node_oid) is not str or node_oid not in self._modes:
            raise ValueError("psm-decision-node-unsupported")
        return self._events[node_oid].consume()

    def standard_navigation(self, node_oid):
        """Prepare the original standard snapshot's immediate rearm effects.

        Jump scope exit is returned separately and belongs to jump execution.
        This never executes a node, callback or transport.
        """
        navigation = self._navigation.standard_snapshot(node_oid)
        for oid in navigation.rearm_decisions:
            self._last[oid] = -1
            self._pending.pop(oid, None)
        return navigation

    def reset_guard_partition(self, root_oid):
        """Reinitialize only this ended guard's decision strategies.

        GuardEngine resets its structural partition before announcing its end.
        Strategy replacement invalidates our pending decision snapshots, while
        the model's node EventMutex objects and other partitions survive. This
        does not acknowledge child calls or establish a vehicle safe stop.
        """
        if (type(root_oid) is not str or root_oid not in self._partition_decisions
                or self._nodes[root_oid]["nodeType"] != 8):
            raise ValueError("psm-decision-guard-partition-required")
        owned = self._partition_decisions[root_oid]
        for oid in owned:
            self._last[oid] = -1
            self._pending.pop(oid, None)
        return owned

    def snapshot(self, node_oid, fields, *, manager_terminated=False, must_terminate_cts=None):
        """Evaluate one retained strategy, without advancing an engine.

        Mode 1 advances structurally after one selected branch and rearms its
        next strategy. Mode 3 restarts its ordered search on every evaluation.
        The source's experimental flag changes when mode 1 records the index;
        callers must supply that runtime setting explicitly. Snapshot completion
        records decision execution, never successful successor/ECU execution.
        A current branch snapshot must be completed or discarded first.
        """
        if type(node_oid) is not str or node_oid not in self._modes:
            raise ValueError("psm-decision-node-unsupported")
        if node_oid in self._pending:
            raise ValueError("psm-decision-current-snapshot-outstanding")
        if type(manager_terminated) is not bool:
            raise ValueError("psm-condition-manager-state-invalid")
        mode = self._modes[node_oid]
        if mode == 1 and self._last[node_oid] >= 0:
            navigation = self.standard_navigation(node_oid)
            self._last[node_oid] = -1
            return PsmSourceDecisionSnapshot(node_oid, "structural-next", next_oid=navigation.next_oid,
                                            rearmed_decisions=navigation.rearm_decisions)
        if mode == 3:
            self._last[node_oid] = -1
        if not manager_terminated:
            # Original MutexCodeExecutor$3 consumes the decision's EventMutex
            # before evaluating its ordered condition list. Structural-next
            # snapshots above do not enter that callback.
            self._events[node_oid].consume()
        branch = self.conditions.select_next_condition(
            node_oid, fields, after_index=self._last[node_oid],
            manager_terminated=manager_terminated, must_terminate_cts=must_terminate_cts)
        if branch is None:
            return PsmSourceDecisionSnapshot(node_oid, "wait")
        snapshot = PsmSourceDecisionSnapshot(node_oid, "branch", branch["nodeOID"], branch["nextOID"], branch["index"])
        if mode == 1 and not self._fix:
            self._last[node_oid] = branch["index"]
        self._pending[node_oid] = snapshot
        return snapshot

    def complete_decision_snapshot(self, snapshot):
        """Record only the exact current decision snapshot as executed.

        Like DecisionMustNotWaitNodeSnapshot.executeOnly, this records the
        index after decision execution. It says nothing about the successor's
        action, reply or completion and cannot authorize a vehicle operation.
        """
        self._current(snapshot)
        self._last[snapshot.decision_oid] = snapshot.index
        del self._pending[snapshot.decision_oid]

    def discard_snapshot(self, snapshot):
        """Discard an unexecuted snapshot without inventing a source reset.

        With the experimental fix disabled, mode 1 has already recorded the
        index during snapshot creation. Discarding does not undo that source
        mutation. Rearming after scope exit requires separate qualification.
        """
        self._current(snapshot)
        del self._pending[snapshot.decision_oid]

    def leave_source_scope(self, node_oid, *, origin_oid):
        """Reset this decision and its source parent decisions on scope exit.

        Both jumps in this exact guide request recursive reset. Other source
        nodes also follow RTDecision's unconditional reset/parent recursion.
        The caller must establish that a scope exit actually occurred; this
        method does not derive it from an ECU reply, Exit button or cancellation.
        Replacing a strategy invalidates its pending project snapshots. It
        does not rearm a vehicle operation or mark a routine safely stopped.
        """
        if type(node_oid) is not str or node_oid not in self._modes:
            raise ValueError("psm-decision-node-unsupported")
        if type(origin_oid) is not str or origin_oid not in self._nodes:
            raise ValueError("psm-decision-scope-origin-unknown")
        reset = []
        while node_oid is not None:
            self._last[node_oid] = -1
            self._pending.pop(node_oid, None)
            reset.append(node_oid)
            node_oid = self._parents[node_oid]
        return tuple(reset)

    def _current(self, snapshot):
        if (type(snapshot) is not PsmSourceDecisionSnapshot
                or self._pending.get(snapshot.decision_oid) is not snapshot):
            raise ValueError("psm-decision-snapshot-stale-or-foreign")
