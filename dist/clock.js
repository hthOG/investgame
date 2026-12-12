export const DAY_DURATION_MS = 45_000;

// Injected time makes the 45-second boundary testable without speeding up production.
export function createTradingClock({
  now = () => performance.now(),
  schedule = setTimeout,
  cancel = clearTimeout,
  onDay = () => {},
  onTick = () => {},
} = {}) {
  let running = false,
    remaining = DAY_DURATION_MS,
    deadline = 0,
    timer = null;
  const emit = () => onTick({ running, remainingMs: remaining, seconds: Math.ceil(remaining / 1000) });
  function tick() {
    timer = null;
    if (!running) return;
    remaining = Math.max(0, deadline - now());
    if (remaining === 0) {
      // Never fast-forward missed days after a delayed callback.
      remaining = DAY_DURATION_MS;
      deadline = now() + DAY_DURATION_MS;
      onDay();
    }
    emit();
    if (running) timer = schedule(tick, Math.min(250, remaining));
  }
  return {
    get running() {
      return running;
    },
    get remainingMs() {
      return running ? Math.max(0, deadline - now()) : remaining;
    },
    start() {
      if (running) return;
      running = true;
      deadline = now() + remaining;
      emit();
      timer = schedule(tick, Math.min(250, remaining));
    },
    pause() {
      if (running) remaining = Math.max(0, deadline - now());
      running = false;
      if (timer !== null) cancel(timer);
      timer = null;
      emit();
    },
    reset() {
      remaining = DAY_DURATION_MS;
      if (running) deadline = now() + remaining;
      emit();
    },
  };
}
