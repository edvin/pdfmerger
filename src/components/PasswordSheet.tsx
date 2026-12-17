import { useEffect, useRef, useState } from "react";

interface Props {
  name: string;
  remaining: number;
  onUnlock: (password: string) => Promise<boolean>;
  onSkip: () => void;
}

/** Asks for the password of one protected PDF. `onUnlock` resolves false for a wrong password. */
export function PasswordSheet({ name, remaining, onUnlock, onSkip }: Props) {
  const [password, setPassword] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPassword("");
    setWrong(false);
    input.current?.focus();
  }, [name]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    const ok = await onUnlock(password);
    setBusy(false);
    if (!ok) {
      setWrong(true);
      input.current?.select();
    }
  };

  return (
    <div className="scrim" onKeyDown={(e) => e.key === "Escape" && onSkip()}>
      <form className="sheet" onSubmit={submit} role="dialog" aria-modal aria-labelledby="pw-title">
        <svg className="sheet-icon" width="36" height="36" viewBox="0 0 36 36" aria-hidden>
          <rect x="7" y="16" width="22" height="16" rx="4" fill="var(--accent)" />
          <path d="M12 16v-4a6 6 0 0 1 12 0v4" fill="none" stroke="var(--accent)" strokeWidth="3" />
          <circle cx="18" cy="24" r="2.2" fill="#fff" />
        </svg>
        <h2 id="pw-title">“{name}” is password-protected</h2>
        <p className="muted">Enter its password to add it. The merged PDF won’t need a password.</p>
        <input
          ref={input}
          type="password"
          value={password}
          placeholder="Password"
          aria-invalid={wrong}
          data-wrong={wrong || undefined}
          onChange={(e) => {
            setPassword(e.target.value);
            setWrong(false);
          }}
        />
        <p className="sheet-error" aria-live="polite">
          {wrong ? "Wrong password. Try again." : remaining > 0 ? `${remaining} more protected ${remaining === 1 ? "file" : "files"} after this` : " "}
        </p>
        <div className="sheet-actions">
          <button type="button" className="btn" onClick={onSkip}>
            Skip
          </button>
          <button type="submit" className="btn primary" disabled={!password || busy}>
            {busy ? "Unlocking…" : "Unlock"}
          </button>
        </div>
      </form>
    </div>
  );
}
