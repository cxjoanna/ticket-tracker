import { Navigate, Route, Routes } from "react-router-dom";
import { useAuth } from "./auth";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import Verify from "./pages/Verify";
import Board from "./pages/Board";
import TicketView from "./pages/TicketView";
import Teams from "./pages/Teams";
import Epics from "./pages/Epics";

function Protected({ children }: { children: JSX.Element }) {
  const { user, loading } = useAuth();
  if (loading) return <div className="center muted">Loading…</div>;
  if (!user) return <Navigate to="/login" replace />;
  return <Layout>{children}</Layout>;
}

export default function App() {
  const { user } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/signup" element={user ? <Navigate to="/" replace /> : <Signup />} />
      <Route path="/verify" element={<Verify />} />

      <Route path="/" element={<Protected><Board /></Protected>} />
      <Route path="/tickets/new" element={<Protected><TicketView mode="create" /></Protected>} />
      <Route path="/tickets/:id" element={<Protected><TicketView mode="edit" /></Protected>} />
      <Route path="/teams" element={<Protected><Teams /></Protected>} />
      <Route path="/epics" element={<Protected><Epics /></Protected>} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
