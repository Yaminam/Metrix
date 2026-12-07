"use client";

import { useEffect, useRef } from "react";
import { trackEvent } from "@/lib/analytics";

// Fires once per real signup, not once per render of this banner (e.g. a
// refresh of the "check your email" page shouldn't double-count).
export function SignupTracker() {
  const fired = useRef(false);
  useEffect(() => {
    if (fired.current) return;
    fired.current = true;
    trackEvent("sign_up");
  }, []);
  return null;
}
