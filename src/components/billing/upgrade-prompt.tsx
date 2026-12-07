"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Sparkles } from "lucide-react";
import { Modal, ModalDescription, ModalTitle } from "@/components/ui/modal";

const EVENT = "visibility-os:upgrade-prompt";

// The plan-limit errors the server returns all read like these. Matching the
// wording keeps one popup working for every limit (prompts, brands, engines,
// paid-only features) without each screen having to know about it.
const LIMIT_PATTERN = /upgrade|plan allows|plan only includes|limited to \d+|only include|only use template|plan_limit_/i;

export function isPlanLimitMessage(message: string) {
  return LIMIT_PATTERN.test(message);
}

export function openUpgradePrompt(message: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

/** Renders nothing; opens the upgrade popup when the message it's given is a plan-limit error. */
export function PlanLimitWatcher({ message }: { message: string }) {
  useEffect(() => {
    if (isPlanLimitMessage(message)) openUpgradePrompt(message);
  }, [message]);
  return null;
}

// Strips the DB trigger's "plan_limit_x:" prefix so raw errors read cleanly.
function clean(message: string) {
  return message.replace(/^plan_limit_[a-z]+:\s*/i, "").replace(/\s*Upgrade (to add more|or delete[^.]*)\.?$/i, "").trim();
}

export function UpgradePromptHost() {
  const router = useRouter();
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const onEvent = (e: Event) => setMessage(String((e as CustomEvent).detail ?? ""));
    window.addEventListener(EVENT, onEvent);
    return () => window.removeEventListener(EVENT, onEvent);
  }, []);

  return (
    <Modal open={message !== null} onClose={() => setMessage(null)} maxWidth="max-w-md">
      <div className="px-6 pt-6 pb-2 text-center">
        <span className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-canvas text-text">
          <Sparkles className="h-5 w-5" />
        </span>
        <ModalTitle>
          <h2 className="mt-4 text-lg font-semibold text-text">Upgrade your account</h2>
        </ModalTitle>
        <ModalDescription>
          <p className="mt-2 text-sm leading-relaxed text-text-muted">{message ? clean(message) : ""}</p>
        </ModalDescription>
        <p className="mt-2 text-sm text-text-muted">Pick a plan with room to grow.</p>
      </div>
      <div className="flex flex-col-reverse gap-2 px-6 pt-4 pb-6 sm:flex-row sm:justify-center">
        <button
          type="button"
          onClick={() => setMessage(null)}
          className="h-10 rounded-full border border-line px-5 text-sm font-medium text-text hover:bg-canvas"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={() => {
            setMessage(null);
            router.push("/#pricing");
          }}
          className="h-10 rounded-full bg-text px-5 text-sm font-semibold text-paper hover:opacity-90"
        >
          See plans
        </button>
      </div>
    </Modal>
  );
}
