import { FormEvent, useEffect, useState } from "react";
import { api, ApiError } from "../api";
import { Team, teamColor } from "../types";

export default function Teams() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [name, setName] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  function load() {
    setLoading(true);
    api<Team[]>("/api/teams")
      .then(setTeams)
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load teams"))
      .finally(() => setLoading(false));
  }

  useEffect(load, []);

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      await api("/api/teams", { method: "POST", body: { name } });
      setName("");
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to create team");
    }
  }

  async function saveRename(teamId: string) {
    setError(null);
    try {
      await api(`/api/teams/${teamId}`, { method: "PUT", body: { name: editName } });
      setEditingId(null);
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to rename team");
    }
  }

  async function remove(team: Team) {
    setError(null);
    if (!window.confirm(`Delete team "${team.name}"?`)) return;
    try {
      await api(`/api/teams/${team.id}`, { method: "DELETE" });
      load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to delete team");
    }
  }

  return (
    <div className="manage-page">
      <div className="page-head">
        <div>
          <h1>Teams</h1>
          <p className="muted">All verified users can view and manage all teams.</p>
        </div>
      </div>

      {error && <div className="alert error">{error}</div>}

      <form className="card inline-form" onSubmit={create}>
        <div className="field grow">
          <label>Team name</label>
          <input
            placeholder="e.g. Platform Engineering"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
          />
        </div>
        <button className="btn primary" type="submit">
          + Create team
        </button>
      </form>

      <div className="card">
        {loading ? (
          <div className="muted">Loading…</div>
        ) : teams.length === 0 ? (
          <div className="muted">No teams yet.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Tickets</th>
                <th>Epics</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => {
                const locked = t.ticket_count > 0 || t.epic_count > 0;
                return (
                  <tr key={t.id}>
                    <td>
                      {editingId === t.id ? (
                        <input value={editName} onChange={(e) => setEditName(e.target.value)} />
                      ) : (
                        <span className="team-name">
                          <span
                            className="team-dot"
                            style={{ background: teamColor(t.id) }}
                          />
                          <strong>{t.name}</strong>
                        </span>
                      )}
                    </td>
                    <td>{t.ticket_count}</td>
                    <td>{t.epic_count}</td>
                    <td className="row-actions">
                      {editingId === t.id ? (
                        <>
                          <button className="btn primary" onClick={() => saveRename(t.id)}>
                            Save
                          </button>
                          <button className="btn" onClick={() => setEditingId(null)}>
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            className="btn"
                            onClick={() => {
                              setEditingId(t.id);
                              setEditName(t.name);
                            }}
                          >
                            Edit
                          </button>
                          <button
                            className="btn danger"
                            disabled={locked}
                            title={locked ? "Delete is disabled while a team contains tickets or epics." : ""}
                            onClick={() => remove(t)}
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <p className="muted small">Delete is disabled while a team contains tickets or epics.</p>
      </div>
    </div>
  );
}
