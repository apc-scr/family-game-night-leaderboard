"use client";

import { FormEvent, useState } from "react";

export function PasswordScreen() {
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/unlock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not unlock the board.");
        setBusy(false);
        return;
      }
      window.location.reload();
    } catch {
      setError("Could not unlock the board. Check your connection.");
      setBusy(false);
    }
  };

  return (
    <main className="unlock">
      <form className="unlock-card" onSubmit={(event) => void onSubmit(event)}>
        <p className="eyebrow">Family Game Night</p>
        <h1>Enter the family password</h1>
        <p className="lede">
          This board is private to the family. Enter the password to see scores
          and update games.
        </p>
        <label className="unlock-label">
          Password
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            autoFocus
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
          />
        </label>
        {error && <p className="unlock-error">{error}</p>}
        <button type="submit" className="share unlock-submit" disabled={busy}>
          {busy ? "Checking…" : "Unlock board"}
        </button>
      </form>
    </main>
  );
}
