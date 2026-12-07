/** The "sounds not checked" pop-up shows at most once per app session (design §7d). */
let warned = false;

/** True the first time it's called in this session, false after. */
export function takeUncheckedWarning(): boolean {
  if (warned) return false;
  warned = true;
  return true;
}

export function resetUncheckedWarningForTests(): void {
  warned = false;
}
