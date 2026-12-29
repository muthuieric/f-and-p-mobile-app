const SIGN_OUT_WAIT_MS = 4000;

let current: string | null = null;

/** The token the server has for this phone, so that sign-out can remove it. */
export const rememberPushToken = (token: string) => {
  current = token;
};

/** Stops alerts to this phone. Never throws, and never holds up sign-out for long. */
export async function forgetPushToken(remove: (token: string) => Promise<unknown>) {
  const token = current;
  current = null;
  if (!token) return;
  let timer: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    remove(token).catch(() => undefined),
    new Promise((resolve) => (timer = setTimeout(resolve, SIGN_OUT_WAIT_MS))),
  ]);
  clearTimeout(timer);
}
