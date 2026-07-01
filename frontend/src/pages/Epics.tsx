import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { Epic, Team } from "../types";

export default function Epics() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamId, setTeamId] = useState("");
  const [epics, setEpics] = useState<Epic[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Editor state (used for both create and edit).
  const [editing, setEditing] = useState<Epic | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");

  useEffect(() => {
    api<Team[]>("/api/teams")
      .then((t) => {
        setTeams(t);
        setTeamId((c) => c || t[0]?.id || "");
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load teams"));
  }, []);

  function loadEpics() {
    if (!teamId) return;
    setLoading(true);
    api<Epic[]>("/api/epics", { query: { team_id: teamId } })
      .then(setEpics)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load epics"))
      .finally(() => setLoading(false));
  }

  useEffect(loadEpics, [teamId]);

  function resetEditor() {
    setEditing(null);
    setTitle("");
    setDescription("");
  }

  function startEdit(epic: Epic) {
    setEditing(epic);
    setTitle(epic.title);
    setDescription(epic.description ?? "");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      if (editing) {
        await api(`/api/epics/${editing.id}`, {
          method: "PUT",
          body: { title, description: description || null },
        });
      } else {
        await api("/api/epics", {
          method: "POST",
          body: { team_id: teamId, title, description: description || null },
        });
      }
      resetEditor();
      loadEpics();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to save epic");
    }
  }

  async function remove(epic: Epic) {
    setError(null);
    if (!window.confirm(`Delete epic "${epic.title}"?`)) return;
    try {
      await api(`/api/epics/${epic.id}`, { method: "DELETE" });
      if (editing?.id === epic.id) resetEditor();
      loadEpics();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete epic");
    }
  }

  return (
    <div className="manage-page">
      <div className="page-head">
        <h1>Epics</h1>
        <div className="field">
          <label>Team</label>
          <select value={teamId} onChange={(e) => setTeamId(e.target.value)}>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <div className="epic-layout">
        <div className="card">
          {loading ? (
            <div className="muted">Loading…</div>
          ) : epics.length === 0 ? (
            <div className="muted">No epics in this team yet.</div>
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Tickets</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {epics.map((e) => {
                  const locked = e.ticket_count > 0;
                  return (
                    <tr key={e.id}>
                      <td>
                        <strong>{e.title}</strong>
                        {e.description && <div className="muted small">{e.description}</div>}
                      </td>
                      <td>{e.ticket_count}</td>
                      <td className="row-actions">
                        <button className="btn" onClick={() => startEdit(e)}>
                          Edit
                        </button>
                        <button
                          className="btn danger"
                          disabled={locked}
                          title={locked ? "Delete is disabled while tickets reference the epic." : ""}
                          onClick={() => remove(e)}
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="muted small">Delete is disabled while tickets reference the epic.</p>
        </div>

        <form className="card epic-editor" onSubmit={save}>
          <h3>{editing ? "Edit epic" : "Create epic"}</h3>
          <div className="field">
            <label>Title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} required />
          </div>
          <div className="field">
            <label>Description (optional)</label>
            <textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} />
          </div>
          <div className="editor-actions">
            {editing && (
              <button type="button" className="btn" onClick={resetEditor}>
                Cancel
              </button>
            )}
            <button className="btn primary" type="submit" disabled={!teamId || !title.trim()}>
              {editing ? "Save" : "+ Create epic"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
