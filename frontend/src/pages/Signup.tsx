import { FormEvent, useState } from "react";
import { Link } from "react-router-dom";
import { api, ApiError } from "../api";

export default function Signup() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("Passwords do not match.");
      return;
    }
    setBusy(true);
    try {
      const res = await api<{ message: string }>("/api/auth/signup", {
        method: "POST",
        body: { email, password },
        auth: false,
      });
      setDone(res.message ?? "Account created. Check your email to verify your account.");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <div className="auth-page">
        <div className="card auth-card">
          <h1>Check your email</h1>
          <div className="alert success">{done}</div>
          <p className="muted">
            Open the verification link we sent to <strong>{email}</strong>. The link is valid for
            24 hours.
          </p>
          <div className="auth-footer">
            <Link to="/login">Back to log in →</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={onSubmit}>
        <h1>Create account</h1>
        <p className="muted">Email verification is required.</p>

        {error && <div className="alert error">{error}</div>}

        <label>Email</label>
        <input type="email" value={email} required onChange={(e) => setEmail(e.target.value)} />

        <label>Password</label>
        <input
          type="password"
          placeholder="Minimum 8 characters"
          value={password}
          required
          onChange={(e) => setPassword(e.target.value)}
        />

        <label>Confirm password</label>
        <input
          type="password"
          value={confirm}
          required
          onChange={(e) => setConfirm(e.target.value)}
        />

        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Creating…" : "Sign up"}
        </button>

        <div className="auth-footer">
          <Link to="/login">Already registered? Log in →</Link>
        </div>
      </form>
    </div>
  );
}
