"""Pinned PSM NextStrategyStandard successor calculation, without execution.

The runtime's condition EXIT follows the enclosing decision's standard next,
rearming each exited decision. A scoped jump leaves only when the destination
has a different decision owner, not merely a different condition. Returned
effects are source data; they neither execute a node nor prove safe stopping.
Fork/join, end-node and embedded-call dispatch remain separate strategies.
"""
from __future__ import annotations

from dataclasses import dataclass

from .piwis_psm_flow import inspect_psm_flow


@dataclass(frozen=True)
class PsmSourceStandardNavigation:
    node_oid: str
    next_oid: str | None
    rearm_decisions: tuple[str, ...] = ()
    leaving_decision_oid: str | None = None


class PsmRollerSourceNavigation:
    def __init__(self, workflow: bytes, node_runtime: bytes):
        self._load(inspect_psm_flow(workflow, node_runtime)["model"])

    @classmethod
    def _from_model(cls, model):
        reader = object.__new__(cls)
        reader._load(model)
        return reader

    def _load(self, model):
        nodes = model["nodes"]
        self._nodes = {node["oid"]: dict(node) for node in nodes}
        if len(self._nodes) != len(nodes) or len(model["conditionScopes"]) != len(nodes):
            raise ValueError("psm-navigation-source-node-table")
        self._scopes = dict(zip(self._nodes, model["conditionScopes"]))
        self._owners = {}
        for sequence in model["decisionNodeSequences"]:
            if not sequence or self._nodes.get(sequence[0], {}).get("nodeType") != 2:
                raise ValueError("psm-navigation-source-decision")
            for condition in sequence[1:]:
                if (condition in self._owners or self._nodes.get(condition, {}).get("nodeType") != 3
                        or self._nodes[condition].get("conditionMode") not in (1, 2)):
                    raise ValueError("psm-navigation-source-condition")
                self._owners[condition] = sequence[0]
        if set(self._owners) != {oid for oid, n in self._nodes.items() if n["nodeType"] == 3}:
            raise ValueError("psm-navigation-source-condition-coverage")
        for oid, node in self._nodes.items():
            nxt, scope = node["oidNext"], self._scopes[oid]
            if (nxt is not None and nxt not in self._nodes
                    or scope is not None and scope not in self._owners):
                raise ValueError("psm-navigation-source-reference")
        # EXIT resolution must terminate even when ordinary next edges loop.
        for root in set(self._owners.values()):
            seen, oid = set(), root
            while oid is not None:
                if oid in seen:
                    raise ValueError("psm-navigation-source-scope-cycle")
                seen.add(oid)
                scope = self._scopes[oid]
                oid = self._owners.get(scope)

    def standard_snapshot(self, node_oid):
        """Resolve the standard strategy only; do not select or execute one.

        The caller must dispatch each node's actual strategy. In particular a
        null standard successor is not successful procedure completion. Rearms
        happen during original snapshot creation; jump scope exit happens only
        when the original jump snapshot executes, so it is a separate effect.
        """
        if type(node_oid) is not str or node_oid not in self._nodes:
            raise ValueError("psm-navigation-node-unknown")
        rearm, seen = [], set()
        def resolve(oid):
            if oid in seen:
                raise ValueError("psm-navigation-exit-cycle")
            seen.add(oid)
            node, condition = self._nodes[oid], self._scopes[oid]
            nxt = node["oidNext"]
            if condition is None:
                return nxt, None
            owner = self._owners[condition]
            if node["nodeType"] == 7:
                target_owner = self._owners.get(self._scopes[nxt]) if nxt is not None else None
                return nxt, owner if target_owner != owner else None
            if nxt is not None:
                return nxt, None
            if self._nodes[condition]["conditionMode"] == 2:
                return owner, None
            rearm.append(owner)
            return resolve(owner)
        nxt, leaving = resolve(node_oid)
        return PsmSourceStandardNavigation(node_oid, nxt, tuple(rearm), leaving)
