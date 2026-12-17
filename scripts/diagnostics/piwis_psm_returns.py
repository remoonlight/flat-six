"""Retained PSM framework return objects and per-root ownership, without I/O.

These are source framework values, not ECU replies or vehicle success. Default
dummy zero and a partially defined zero have different identities, and neither
proves a call completed. Event/exception references intentionally remain aliases.
Fork engines, parameter containers and the full callpoint lifecycle are separate.
"""
from dataclasses import dataclass
from types import MappingProxyType


def _integer(value, bits):
    if type(value) is not int or not -(2 ** (bits - 1)) <= value < 2 ** (bits - 1):
        raise ValueError("psm-return-integer-invalid")


@dataclass(frozen=True)
class PsmSourceReturnSnapshot:
    return_value: int = 0
    return_message: str = ""
    failure_code: int = 0
    is_dummy: bool = False
    current_event: object = None
    associated_exception: BaseException | None = None
    exception_validity_range: int = -1
    exception_time_nanos: int = 0
    consumed_exception: BaseException | None = None

    def __post_init__(self):
        for value in (self.return_value, self.failure_code, self.exception_validity_range):
            _integer(value, 32)
        _integer(self.exception_time_nanos, 64)
        if (type(self.is_dummy) is not bool or type(self.return_message) is not str
                or self.associated_exception is not None and not isinstance(self.associated_exception, BaseException)
                or self.consumed_exception is not None and not isinstance(self.consumed_exception, BaseException)):
            raise ValueError("psm-return-fields-invalid")


class PsmSourceReturnValues:
    """Mutable source holder; the owner's model lock serializes operations.

    Snapshot objects are immutable, but the two opaque reference fields retain
    their source identity. Exception text is not copied into diagnostic status.
    No numeric return value is interpreted here as a successful vehicle action.
    """

    def __init__(self, *, is_dummy=False):
        if type(is_dummy) is not bool:
            raise ValueError("psm-return-dummy-flag-invalid")
        self._state = PsmSourceReturnSnapshot(is_dummy=is_dummy)

    def snapshot(self):
        return self._state

    def set_values(self, *, return_value, return_message=None, failure_code=0, current_event=None):
        if return_message is not None and type(return_message) is not str:
            raise ValueError("psm-return-message-invalid")
        old = self._state
        self._state = PsmSourceReturnSnapshot(return_value, return_message or "", failure_code,
            old.is_dummy, current_event, old.associated_exception, old.exception_validity_range,
            old.exception_time_nanos, old.consumed_exception)

    def associate_exception(self, error, *, validity_range, time_nanos):
        _integer(validity_range, 32)
        _integer(time_nanos, 64)
        if error is not None and not isinstance(error, BaseException):
            raise ValueError("psm-return-exception-invalid")
        old = self._state
        if validity_range < old.exception_validity_range:
            return
        self._state = PsmSourceReturnSnapshot(old.return_value, old.return_message, old.failure_code,
            old.is_dummy, old.current_event, error, validity_range, time_nanos, old.consumed_exception)

    def consume_exception(self):
        old = self._state
        self._state = PsmSourceReturnSnapshot(old.return_value, old.return_message, old.failure_code,
            old.is_dummy, old.current_event, None, -1, old.exception_time_nanos, old.associated_exception)
        return old.associated_exception

    def copy_from(self, incoming):
        if type(incoming) is not PsmSourceReturnSnapshot:
            raise ValueError("psm-return-source-snapshot-required")
        # Native copy writes the scalar/event fields before the exception's
        # priority check. It retains destination dummy/consumed properties.
        self.set_values(return_value=incoming.return_value, return_message=incoming.return_message,
                        failure_code=incoming.failure_code, current_event=incoming.current_event)
        self.associate_exception(incoming.associated_exception,
            validity_range=incoming.exception_validity_range, time_nanos=incoming.exception_time_nanos)


class PsmSourceReturnMap:
    """Non-fork source roots only; caller holds the owning model lock.

    Like the original map, a child return updates an existing holder in place.
    It does not create a missing holder. Explicit set replaces the holder; map
    snapshots copy keys while preserving holder references. Terminated reads
    return fresh dummy objects without updating this map.
    """

    def __init__(self, roots):
        if (type(roots) is not tuple or not roots or any(type(root) is not str or not root for root in roots)
                or len(set(roots)) != len(roots)):
            raise ValueError("psm-return-roots-invalid")
        self._roots = frozenset(roots)
        self._values = {}

    def _check(self, root, manager_terminated):
        if type(root) is not str or root not in self._roots:
            raise ValueError("psm-return-root-unknown")
        if type(manager_terminated) is not bool:
            raise ValueError("psm-return-manager-state-invalid")

    def peek(self, root):
        self._check(root, False)
        return self._values.get(root)

    def last(self, root, *, manager_terminated=False):
        self._check(root, manager_terminated)
        if manager_terminated:
            return PsmSourceReturnValues(is_dummy=True)
        if self._values.get(root) is None:
            self._values[root] = PsmSourceReturnValues(is_dummy=True)
        return self._values[root]

    def set(self, root, value, *, manager_terminated=False):
        self._check(root, manager_terminated)
        if value is not None and type(value) is not PsmSourceReturnValues:
            raise ValueError("psm-return-holder-required")
        if not manager_terminated:
            self._values[root] = value

    def copy_return(self, root, incoming, *, manager_terminated=False):
        self._check(root, manager_terminated)
        if incoming is not None and type(incoming) is not PsmSourceReturnSnapshot:
            raise ValueError("psm-return-source-snapshot-required")
        current = self._values.get(root)
        if not manager_terminated and current is not None and incoming is not None:
            current.copy_from(incoming)

    def entries(self):
        return MappingProxyType(dict(self._values))

    def clear(self):
        self._values.clear()
