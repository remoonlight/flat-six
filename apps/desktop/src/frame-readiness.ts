export function createFrameReadiness<P>(compile: () => readonly P[], isReady: (program: P) => boolean) {
  let dirty = true;
  let pending: readonly P[] = [];
  return {
    invalidate() { dirty = true; },
    ready() {
      if (dirty) {
        pending = compile();
        dirty = false;
      }
      pending = pending.filter(program => !isReady(program));
      return pending.length === 0;
    },
  };
}
