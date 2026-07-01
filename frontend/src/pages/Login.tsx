import { FormEvent, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";
import { api, ApiError } from "../api";

export default function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [unverified, setUnverified] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setUnverified(false);
    setBusy(true);
    try {
      await login(email, password);
      navigate("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
        if (err.status === 403) setUnverified(true);
      } else {
        setError("Something went wrong");
      }
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setNotice(null);
    try {
      await api("/api/auth/resend", { method: "POST", body: { email }, auth: false });
      setNotice("If the account exists and is unverified, a new email has been sent.");
    } catch {
      setNotice("Could not request a new email.");
    }
  }

  return (
    <div className="auth-page">
      <form className="card auth-card" onSubmit={onSubmit}>
        <h1>Log in</h1>
        <p className="muted">Use your verified account.</p>

        {error && <div className="alert error">{error}</div>}
        {notice && <div className="alert success">{notice}</div>}

        <label>Email</label>
        <input type="email" value={email} required onChange={(e) => setEmail(e.target.value)} />

        <label>Password</label>
        <input
          type="password"
          value={password}
          required
          onChange={(e) => setPassword(e.target.value)}
        />

        <button className="btn primary" type="submit" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>

        {unverified && (
          <div className="resend">
            <span className="muted">Account not verified?</span>
            <button type="button" className="btn" onClick={resend}>
              Resend email
            </button>
          </div>
        )}

        <div className="auth-footer">
          <Link to="/signup">Create an account →</Link>
        </div>
      </form>
    </div>
  );
}
