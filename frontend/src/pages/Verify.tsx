import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api";

type Status = "working" | "ok" | "error";

export default function Verify() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [status, setStatus] = useState<Status>("working");
  const [message, setMessage] = useState("");
  const [email, setEmail] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function run() {
      if (!token) {
        setStatus("error");
        setMessage("Missing verification token.");
        return;
      }
      try {
        await api("/api/auth/verify", { method: "POST", query: { token }, auth: false });
        if (active) {
          setStatus("ok");
          setMessage("Your account is ready to use.");
        }
      } catch (err) {
        if (active) {
          setStatus("error");
          setMessage(err instanceof ApiError ? err.message : "Verification failed.");
        }
      }
    }
    run();
    return () => {
      active = false;
    };
  }, [token]);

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
      <div className="card auth-card center-text">
        <h1>Email verification</h1>

        {status === "working" && <p className="muted">Verifying…</p>}

        {status === "ok" && (
          <>
            <div className="verify-check">✓</div>
            <h2>Email verified</h2>
            <p className="muted">{message}</p>
            <Link className="btn primary block" to="/login">
              Continue to login
            </Link>
          </>
        )}

        {status === "error" && (
          <>
            <div className="alert error">{message}</div>
            <p className="muted">Expired or invalid link? Request a new verification email.</p>
            <input
              type="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <button className="btn block" onClick={resend} disabled={!email}>
              Resend email
            </button>
            {notice && <div className="alert success">{notice}</div>}
            <div className="auth-footer">
              <Link to="/login">Back to log in →</Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
