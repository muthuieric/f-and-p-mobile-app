/** Whether the rider has an accepted, unfinished job. Location is shared in the background only then. */
let onDuty = false;
const listeners = new Set<() => void>();

export const getDuty = () => onDuty;
export const setDuty = (next: boolean) => {
  if (next === onDuty) return;
  onDuty = next;
  listeners.forEach((fn) => fn());
};
export const subscribeDuty = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
