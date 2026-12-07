// Database and provider errors are written for developers. Plan-limit errors
// are deliberate customer messages (raised by our own triggers), so they pass
// through; everything else is logged for us and replaced with plain language.
const INTENDED = /^plan_limit_|upgrade|plan allows|plan only includes|limited to \d+|only include/i;

export function userError(message: string, fallback = "Something went wrong. Please try again in a moment."): string {
  if (INTENDED.test(message)) return message;
  console.error("user-facing error hidden:", message);
  return fallback;
}
