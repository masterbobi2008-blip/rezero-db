import { useId, useState } from "react";
import type { SignInResult } from "../api/client";

// What each answer says (UX words are the page's, the waits are Go's).
function sayWhy(result: Extract<SignInResult, { ok: false }>): string {
  switch (result.why) {
    case "wrong":
      return "That name and passphrase don’t match.";
    case "slow":
      return result.wait ?? "Too many tries. Try again in a little while.";
    case "fill":
      return "Fill in both.";
    case "offline":
      return "Couldn’t reach the server.";
  }
}

const field = "mt-1 min-h-11 w-full rounded-md border border-edge bg-raised px-3 text-base";

/**
 * The sign-in page (D8 A3, D11): a real form with a visible name field, so
 * the password manager of Chrome, Samsung and Google offers to save and fill
 * it (A11Y-6, WCAG 3.3.8). Paste is never blocked; Enter sends it.
 */
export function SignIn({
  ended,
  submit,
  done,
}: {
  /** True when a session ended mid-page. */
  ended: boolean;
  submit: (name: string, passphrase: string) => Promise<SignInResult>;
  done: () => void;
}) {
  const id = useId();
  const [name, setName] = useState("");
  const [passphrase, setPassphrase] = useState("");
  const [shown, setShown] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");

  async function send(event: React.SyntheticEvent) {
    event.preventDefault();
    if (busy) return;
    if (name.trim() === "" || passphrase === "") {
      setProblem("Fill in both.");
      return;
    }
    setBusy(true);
    setProblem("");
    try {
      const result = await submit(name.trim(), passphrase);
      if (result.ok) {
        done();
        return;
      }
      setProblem(sayWhy(result));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby={`${id}-heading`} className="mx-auto max-w-sm">
      <h1 id={`${id}-heading`} className="text-2xl font-medium">
        Sign in
      </h1>
      {ended && (
        <p role="status" className="mt-3">
          You were signed out. Sign in to carry on.
        </p>
      )}
      <form onSubmit={(e) => void send(e)} className="mt-6 space-y-5" noValidate>
        <div>
          <label htmlFor={`${id}-name`} className="font-medium">
            Name
          </label>
          <input
            id={`${id}-name`}
            name="username"
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            value={name}
            onChange={(e) => {
              setName(e.target.value);
            }}
            className={field}
          />
        </div>
        <div>
          <label htmlFor={`${id}-passphrase`} className="font-medium">
            Passphrase
          </label>
          <div className="flex gap-2">
            <input
              id={`${id}-passphrase`}
              name="password"
              type={shown ? "text" : "password"}
              autoComplete="current-password"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={passphrase}
              onChange={(e) => {
                setPassphrase(e.target.value);
              }}
              className={field}
            />
            <button
              type="button"
              aria-pressed={shown}
              onClick={() => {
                setShown(!shown);
              }}
              className="mt-1 min-h-11 min-w-16 rounded-md border border-edge px-3"
            >
              {shown ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        {/* Always in the page, so a screen reader announces what lands in it. */}
        <div role="alert" className="min-h-6 text-base">
          {problem}
        </div>
        <button
          type="submit"
          disabled={busy}
          className="min-h-11 w-full rounded-md bg-action border border-action-edge px-5 font-medium text-on-action disabled:opacity-60"
        >
          {busy ? "Signing in…" : "Sign in"}
        </button>
      </form>
    </section>
  );
}
