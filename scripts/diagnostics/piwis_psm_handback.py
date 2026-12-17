"""Explicit source controller handback observations, with no runtime or I/O.

TSManagerFields returns no-change without querying a controller when notification
support is off. Otherwise its returned DynamicModeSetter selects run, step or
no-change. A null result is unknown, not permission to run. Factory names are
not vehicle stop semantics: this retained runtime's setterForStop() constructs
the same flags as setterForRun(). No stop request is exposed by this model.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class PsmSourceCallHandback:
    needs_notifications: bool = False
    returned_mode: str | None = None

    def __post_init__(self):
        if (type(self.needs_notifications) is not bool
                or self.returned_mode is not None and (type(self.returned_mode) is not str
                    or self.returned_mode not in ('run', 'step', 'no-change'))):
            raise ValueError('psm-handback-observation-invalid')

    def resolve_dynamic_step(self, current_dynamic_step):
        if type(current_dynamic_step) is not bool:
            raise ValueError('psm-handback-current-mode-required')
        if not self.needs_notifications or self.returned_mode == 'no-change':
            return current_dynamic_step
        if self.returned_mode is None:
            raise ValueError('psm-handback-null-controller-result')
        return self.returned_mode == 'step'
