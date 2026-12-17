"""Explicit multi-partition source graph; no original job or client runs."""
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from scripts.diagnostics import piwis_psm_decisions as decisions_module
from scripts.diagnostics.piwis_psm_dispatch import PsmSourceExecutionGroup, PsmSourceExecutionLane
from scripts.diagnostics.piwis_psm_guards import PsmRollerSourceGuards
from scripts.diagnostics.tests.test_piwis_psm_shared_model import fixture


def partition_fixture(*, invalid_root=False, asynchronous_guard=False):
    source, initial = fixture()
    for node in source._nodes.values():
        oid = node['oid']
        node['structuralRootOID'] = ('main' if oid in ('main', 'call', 'main-end')
                                     else 'guard-' + oid.rsplit('-', 1)[1])
    sequences = []
    for root, target in [('main', 'call'), ('guard-0', 'action-0'), ('guard-1', 'action-1')]:
        oid, condition = root + '-decision', root + '-condition'
        source._nodes[root]['oidNext'] = oid
        source._nodes[oid] = dict(oid=oid, nodeType=2, oidNext=None, decisionType=1,
                                 structuralRootOID=root, isIgnored=False, ignoreCodeMutex=False)
        source._nodes[condition] = dict(oid=condition, nodeType=3, oidNext=target, conditionMode=1,
                                       structuralRootOID=root, isIgnored=False, ignoreCodeMutex=False)
        sequences.append([oid, condition])
    nodes = list(source._nodes.values())
    model = dict(nodes=nodes, conditionScopes=[None] * len(nodes), decisionNodeSequences=sequences)
    if invalid_root:
        source._nodes['guard-0-decision']['structuralRootOID'] = 'not-a-root'
    source._nodes['action-0']['shouldStartAsynchronously'] = asynchronous_guard
    def start(fields, *, root_oid):
        decisions = decisions_module.PsmRollerSourceDecisions(
            b'explicit-fixture', b'explicit-fixture', experimental_snapshot_fix=True)
        guards = object.__new__(PsmRollerSourceGuards)
        triggers = SimpleNamespace(trigger_ids=tuple('guard-' + str(i) for i in range(9)),
                                   evaluate_trigger=lambda oid, state: state['hasError'])
        guards._configure(model, triggers, SimpleNamespace(trigger_ids=()))
        return PsmSourceExecutionLane(source, fields, root_oid, decisions, guards)
    source.start = start
    conditions = SimpleNamespace(decision_ids=tuple(s[0] for s in sequences))
    def select(oid, fields, **kwargs):
        condition = oid.removesuffix('-decision') + '-condition'
        return dict(nodeOID=condition, nextOID=source._nodes[condition]['oidNext'], index=0)
    conditions.select_next_condition = select
    with patch.object(decisions_module, 'inspect_psm_flow', return_value={'model': model}), \
            patch.object(decisions_module, 'PsmRollerSourceConditions', return_value=conditions):
        # A patched condition reader does not replace current_state used by
        # dispatch; it still filters the explicit shared source field model.
        group = PsmSourceExecutionGroup(source, initial.fields)
    return source, group


class PiwisPsmPartitionTests(unittest.TestCase):
    def test_guard_end_resets_own_strategy_before_restart_and_keeps_other_work(self):
        _, group = partition_fixture()
        main = group.advance('main')
        other = group.advance('guard-1')
        action = group.advance('guard-0')
        reader = group._decisions
        self.assertTrue(all(lane._decisions is reader for lane in group._lanes.values()))
        self.assertEqual(reader._last, dict.fromkeys(reader.decision_ids, 0))
        for oid in reader.decision_ids:
            reader.notify_data_model_changed(oid)
        group.invoke('guard-0', action, 'apply_local_action')
        self.assertIsNone(group.advance('guard-0'))
        self.assertEqual(reader._last, {'main-decision': 0, 'guard-0-decision': -1, 'guard-1-decision': 0})
        self.assertIs(group.advance('main'), main)
        self.assertIs(group.advance('guard-1'), other)
        self.assertEqual(group.status['owned_operations'], 2)
        for oid in reader.decision_ids:
            self.assertTrue(reader.consume_data_model_changed(oid))

    def test_replaced_partition_invalidates_only_its_pending_snapshot(self):
        _, group = partition_fixture()
        reader = group._decisions
        own = reader.snapshot('guard-0-decision', {})
        other = reader.snapshot('guard-1-decision', {})
        self.assertEqual(reader.reset_guard_partition('guard-0'), ('guard-0-decision',))
        with self.assertRaisesRegex(ValueError, 'stale-or-foreign'):
            reader.complete_decision_snapshot(own)
        reader.complete_decision_snapshot(other)
        self.assertEqual(reader._last['guard-1-decision'], 0)
        for bad in ('main', 'call', 'missing', None, []):
            before = dict(reader._last)
            with self.assertRaisesRegex(ValueError, 'guard-partition-required'):
                reader.reset_guard_partition(bad)
            self.assertEqual(reader._last, before)

    def test_source_partition_must_resolve_to_a_declared_root(self):
        with self.assertRaisesRegex(ValueError, 'partition-unmatched'):
            partition_fixture(invalid_root=True)

    def test_end_reset_runs_once_and_does_not_acknowledge_async_child(self):
        _, group = partition_fixture(asynchronous_guard=True)
        reader = group._decisions
        reader.reset_guard_partition = Mock(wraps=reader.reset_guard_partition)
        action = group.advance('guard-0')
        group.invoke('guard-0', action, 'complete', field_updates={}, execution_succeeded=True)
        self.assertIsNone(group.advance('guard-0'))
        self.assertEqual(group.status['owned_operations'], 1)
        self.assertIsNone(group.advance('guard-0'))
        reader.reset_guard_partition.assert_called_once_with('guard-0')
        self.assertEqual(group.status['owned_operations'], 1)
        group.invoke('guard-0', action, 'finish_async', field_updates={}, execution_succeeded=True)
        self.assertEqual(group.status['owned_operations'], 0)

    def test_delayed_activation_preserves_same_model_and_intervening_strategy(self):
        source, group = partition_fixture()
        action = group.advance('guard-0')
        group.invoke('guard-0', action, 'apply_local_action')
        group.advance('guard-0')
        reader = group._decisions
        group.update_fields({'hasError': False}); group.notify_data_model_changed()
        group.update_fields({'hasError': True}); group.notify_data_model_changed()
        ticket = group.prepare_guard_restart('guard-0')
        self.assertIsNotNone(ticket)
        pending = reader.snapshot('main-decision', {})
        old = group._lanes['guard-0']
        # The restarted frame factory remains an explicit test model.
        source.start = lambda fields, root_oid: type(old)(source, fields, root_oid,
                                                        SimpleNamespace(), old._guards)
        group.activate_guard_restart('guard-0', ticket)
        self.assertIs(group._lanes['guard-0']._decisions, reader)
        reader.complete_decision_snapshot(pending)
        self.assertEqual(reader._last['main-decision'], 0)
        self.assertEqual(group.advance('guard-0').node_oid, 'action-0')


if __name__ == '__main__':
    unittest.main()
