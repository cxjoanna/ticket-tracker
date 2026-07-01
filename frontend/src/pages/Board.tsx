import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  DragDropContext,
  Draggable,
  Droppable,
  DropResult,
} from "@hello-pangea/dnd";
import { api, ApiError } from "../api";
import {
  Epic,
  Team,
  Ticket,
  TicketState,
  TICKET_STATES,
  TICKET_TYPES,
  TicketType,
  stateLabel,
  typeLabel,
  teamColor,
} from "../types";

const TEAM_KEY = "tt_selected_team";

export default function Board() {
  const navigate = useNavigate();
  const [teams, setTeams] = useState<Team[]>([]);
  const [teamId, setTeamId] = useState<string>(localStorage.getItem(TEAM_KEY) ?? "");
  const [epics, setEpics] = useState<Epic[]>([]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<"" | TicketType>("");
  const [epicFilter, setEpicFilter] = useState<string>("");

  // Load teams once.
  useEffect(() => {
    api<Team[]>("/api/teams")
      .then((t) => {
        setTeams(t);
        // Keep the restored team only if it still exists; otherwise fall back
        // to the first team so a deleted/stale selection can't strand the board.
        setTeamId((current) => (t.some((x) => x.id === current) ? current : t[0]?.id || ""));
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load teams"));
  }, []);

  // Load epics when team changes.
  useEffect(() => {
    if (!teamId) return;
    localStorage.setItem(TEAM_KEY, teamId);
    setEpicFilter("");
    api<Epic[]>("/api/epics", { query: { team_id: teamId } })
      .then(setEpics)
      .catch(() => setEpics([]));
  }, [teamId]);

  const loadTickets = useCallback(() => {
    if (!teamId) {
      setTickets([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    api<Ticket[]>("/api/tickets", {
      query: {
        team_id: teamId,
        q: search || undefined,
        type: typeFilter || undefined,
        epic_id: epicFilter || undefined,
      },
    })
      .then((t) => {
        setTickets(t);
        setError(null);
      })
      .catch((e) => setError(e instanceof ApiError ? e.message : "Failed to load tickets"))
      .finally(() => setLoading(false));
  }, [teamId, search, typeFilter, epicFilter]);

  // Debounce filter changes lightly to keep search responsive.
  useEffect(() => {
    const h = setTimeout(loadTickets, 200);
    return () => clearTimeout(h);
  }, [loadTickets]);

  const columns = useMemo(() => {
    const grouped: Record<TicketState, Ticket[]> = {
      new: [],
      ready_for_implementation: [],
      in_progress: [],
      ready_for_acceptance: [],
      done: [],
    };
    for (const t of tickets) grouped[t.state].push(t);
    // Backend already returns most-recently-modified first.
    return grouped;
  }, [tickets]);

  async function onDragEnd(result: DropResult) {
    const { destination, source, draggableId } = result;
    if (!destination) return;
    if (destination.droppableId === source.droppableId) return;

    const newState = destination.droppableId as TicketState;
    const moved = tickets.find((t) => t.id === draggableId);
    if (!moved) return;
    const previous = tickets;

    // Optimistic update.
    setTickets((prev) =>
      prev.map((t) => (t.id === draggableId ? { ...t, state: newState } : t))
    );

    try {
      const updated = await api<Ticket>(`/api/tickets/${draggableId}/state`, {
        method: "PATCH",
        body: { state: newState },
      });
      setTickets((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    } catch (e) {
      // Revert and surface an error per spec.
      setTickets(previous);
      setError(e instanceof ApiError ? e.message : "Failed to move ticket; reverted.");
    }
  }

  function clearFilters() {
    setSearch("");
    setTypeFilter("");
    setEpicFilter("");
  }

  if (teams.length === 0) {
    return (
      <div className="empty">
        <p>No teams yet.</p>
        <button className="btn primary" onClick={() => navigate("/teams")}>
          Create your first team
        </button>
      </div>
    );
  }

  return (
    <div className="board-page">
      <div className="board-toolbar">
        <div className="field">
          <label>Team</label>
          <select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="team-select"
            style={{ borderLeft: `5px solid ${teamColor(teamId)}` }}
          >
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field grow">
          <label>Search</label>
          <input
            placeholder="Search title…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div className="field">
          <label>Type</label>
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as any)}>
            <option value="">All types</option>
            {TICKET_TYPES.map((t) => (
              <option key={t} value={t}>
                {typeLabel(t)}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label>Epic</label>
          <select value={epicFilter} onChange={(e) => setEpicFilter(e.target.value)}>
            <option value="">All epics</option>
            {epics.map((e) => (
              <option key={e.id} value={e.id}>
                {e.title}
              </option>
            ))}
          </select>
        </div>

        <button className="btn" onClick={clearFilters}>
          Clear
        </button>
        <button
          className="btn primary"
          onClick={() => navigate(`/tickets/new?team=${teamId}`)}
        >
          + New ticket
        </button>
      </div>

      {error && <div className="alert error">{error}</div>}

      <DragDropContext onDragEnd={onDragEnd}>
        <div className="board">
          {TICKET_STATES.map((state) => (
            <Droppable droppableId={state} key={state}>
              {(provided, snapshot) => (
                <div
                  className={`column column-${state} ${snapshot.isDraggingOver ? "drag-over" : ""}`}
                  ref={provided.innerRef}
                  {...provided.droppableProps}
                >
                  <div className="column-header">
                    <span>{stateLabel(state)}</span>
                    <span className="count">{columns[state].length}</span>
                  </div>
                  <div className="column-body">
                    {loading ? (
                      <div className="muted small">Loading…</div>
                    ) : columns[state].length === 0 ? (
                      <div className="muted small empty-col">No tickets</div>
                    ) : (
                      columns[state].map((ticket, index) => (
                        <Draggable draggableId={ticket.id} index={index} key={ticket.id}>
                          {(dragProvided, dragSnapshot) => (
                            <div
                              ref={dragProvided.innerRef}
                              {...dragProvided.draggableProps}
                              {...dragProvided.dragHandleProps}
                              className={`card ${dragSnapshot.isDragging ? "dragging" : ""}`}
                              onClick={() => navigate(`/tickets/${ticket.id}`)}
                            >
                              <span className={`badge type-${ticket.type}`}>
                                {ticket.type.toUpperCase()}
                              </span>
                              <div className="card-title">{ticket.title}</div>
                              {ticket.epic_title && (
                                <div className="card-epic">Epic: {ticket.epic_title}</div>
                              )}
                            </div>
                          )}
                        </Draggable>
                      ))
                    )}
                    {provided.placeholder}
                  </div>
                </div>
              )}
            </Droppable>
          ))}
        </div>
      </DragDropContext>
    </div>
  );
}
