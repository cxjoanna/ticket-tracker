import { FormEvent, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { api, ApiError } from "../api";
import {
  Comment,
  Epic,
  Team,
  Ticket,
  TicketState,
  TICKET_STATES,
  TICKET_TYPES,
  TicketType,
  stateLabel,
  typeLabel,
} from "../types";

interface Props {
  mode: "create" | "edit";
}

function formatTs(ts: string | undefined): string {
  if (!ts) return "";
  return new Date(ts).toLocaleString(undefined, { timeZone: "UTC" }) + " UTC";
}

export default function TicketView({ mode }: Props) {
  const navigate = useNavigate();
  const { id } = useParams();
  const [params] = useSearchParams();

  const [teams, setTeams] = useState<Team[]>([]);
  const [epics, setEpics] = useState<Epic[]>([]);

  const [teamId, setTeamId] = useState("");
  const [type, setType] = useState<TicketType>("bug");
  const [state, setState] = useState<TicketState>("new");
  const [epicId, setEpicId] = useState<string>("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");

  const [ticket, setTicket] = useState<Ticket | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  // Load teams.
  useEffect(() => {
    api<Team[]>("/api/teams").then(setTeams).catch(() => setTeams([]));
  }, []);

  // Initialize for create mode.
  useEffect(() => {
    if (mode === "create") {
      const t = params.get("team");
      if (t) setTeamId(t);
      setLoading(false);
    }
  }, [mode]);

  // Load ticket + comments for edit mode.
  useEffect(() => {
    if (mode !== "edit" || !id) return;
    setLoading(true);
    Promise.all([
      api<Ticket>(`/api/tickets/${id}`),
      api<Comment[]>(`/api/tickets/${id}/comments`),
    ])
      .then(([t, c]) => {
        setTicket(t);
        setTeamId(t.team_id);
        setType(t.type);
        setState(t.state);
        setEpicId(t.epic_id ?? "");
        setTitle(t.title);
        setBody(t.body);
        setComments(c);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load ticket"))
      .finally(() => setLoading(false));
  }, [mode, id]);

  // Load epics for the selected team; clear epic if it no longer belongs.
  useEffect(() => {
    if (!teamId) {
      setEpics([]);
      return;
    }
    api<Epic[]>("/api/epics", { query: { team_id: teamId } })
      .then((list) => {
        setEpics(list);
        setEpicId((current) => (list.some((e) => e.id === current) ? current : ""));
      })
      .catch(() => setEpics([]));
  }, [teamId]);

  const canSave = useMemo(
    () => teamId && title.trim() && body.trim(),
    [teamId, title, body]
  );

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const payload = {
      team_id: teamId,
      type,
      state,
      epic_id: epicId || null,
      title,
      body,
    };
    try {
      if (mode === "create") {
        const created = await api<Ticket>("/api/tickets", { method: "POST", body: payload });
        navigate(`/tickets/${created.id}`);
      } else if (id) {
        const updated = await api<Ticket>(`/api/tickets/${id}`, { method: "PUT", body: payload });
        setTicket(updated);
        navigate("/");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save ticket");
    } finally {
      setBusy(false);
    }
  }

  async function onDelete() {
    if (!id || !window.confirm("Delete this ticket and its comments? This cannot be undone."))
      return;
    try {
      await api(`/api/tickets/${id}`, { method: "DELETE" });
      navigate("/");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete ticket");
    }
  }

  async function postComment(e: FormEvent) {
    e.preventDefault();
    if (!id || !newComment.trim()) return;
    try {
      const c = await api<Comment>(`/api/tickets/${id}/comments`, {
        method: "POST",
        body: { body: newComment },
      });
      setComments((prev) => [...prev, c]);
      setNewComment("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to add comment");
    }
  }

  if (loading) return <div className="center muted">Loading…</div>;

  return (
    <div className="ticket-page">
      <button className="link back" onClick={() => navigate("/")}>
        ← Back to board
      </button>

      <div className="ticket-head">
        <div className="meta muted small">
          {mode === "edit" && ticket && (
            <>
              Created by {ticket.created_by_email ?? "unknown"} · Created{" "}
              {formatTs(ticket.created_at)} · Modified {formatTs(ticket.modified_at)}
            </>
          )}
        </div>
        <div className="actions">
          {mode === "edit" && (
            <button className="btn danger" onClick={onDelete}>
              Delete
            </button>
          )}
          <button className="btn primary" form="ticket-form" type="submit" disabled={busy || !canSave}>
            {mode === "create" ? "Create" : "Save"}
          </button>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="ticket-layout">
        <form id="ticket-form" className="card ticket-form" onSubmit={onSubmit}>
          <div className="row">
            <div className="field grow">
              <label>Team</label>
              <select value={teamId} onChange={(e) => setTeamId(e.target.value)} required>
                <option value="" disabled>
                  Select a team
                </option>
                {teams.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Type</label>
              <select value={type} onChange={(e) => setType(e.target.value as TicketType)}>
                {TICKET_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {typeLabel(t)}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>State</label>
              <select value={state} onChange={(e) => setState(e.target.value as TicketState)}>
                {TICKET_STATES.map((s) => (
                  <option key={s} value={s}>
                    {stateLabel(s)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label>Epic</label>
            <select value={epicId} onChange={(e) => setEpicId(e.target.value)} disabled={!teamId}>
              <option value="">No epic</option>
              {epics.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>

          <div className="field">
            <label>Body</label>
            <textarea rows={10} value={body} onChange={(e) => setBody(e.target.value)} required />
          </div>
        </form>

        {mode === "edit" && (
          <div className="card comments">
            <h3>Comments <span className="count">{comments.length}</span></h3>
            <div className="comment-list">
              {comments.length === 0 && <div className="muted small">No comments yet.</div>}
              {comments.map((c) => (
                <div className="comment" key={c.id}>
                  <div className="comment-head">
                    <strong>{c.author_email ?? "unknown"}</strong>
                    <span className="muted small">{formatTs(c.created_at)}</span>
                  </div>
                  <div className="comment-body">{c.body}</div>
                </div>
              ))}
            </div>
            <form className="add-comment" onSubmit={postComment}>
              <textarea
                rows={3}
                placeholder="Write a comment…"
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
              />
              <button className="btn primary" type="submit" disabled={!newComment.trim()}>
                Post comment
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
}
