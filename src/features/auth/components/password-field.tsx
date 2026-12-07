"use client";

import { useState } from "react";
import { Eye, EyeOff, Lock } from "lucide-react";
import { authInputClass } from "./auth-fields";

export function PasswordField({
  label = "Password",
  placeholder = "Password",
  minLength,
  autoComplete = "current-password",
}: {
  label?: string;
  placeholder?: string;
  minLength?: number;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="relative">
      <label htmlFor="password" className="sr-only">
        {label}
      </label>
      <Lock className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-text-faint" />
      <input
        id="password"
        type={visible ? "text" : "password"}
        name="password"
        required
        minLength={minLength}
        autoComplete={autoComplete}
        placeholder={placeholder}
        className={`${authInputClass} pr-10`}
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute top-1/2 right-3 -translate-y-1/2 text-text-faint transition-colors hover:text-text"
        aria-label={visible ? "Hide password" : "Show password"}
        aria-pressed={visible}
      >
        {visible ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}
