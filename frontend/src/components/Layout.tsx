import { ReactNode, useState } from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth } from "../auth";

export default function Layout({ children }: { children: ReactNode }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  function handleLogout() {
    logout();
    navigate("/login");
  }

  return (
    <div className="app">
      <header className="header">
        <div className="brand">TICKET TRACKER</div>
        <nav className="nav">
          <NavLink to="/" end>Board</NavLink>
          <NavLink to="/teams">Teams</NavLink>
          <NavLink to="/epics">Epics</NavLink>
        </nav>
        <div className="user-menu">
          <button className="link" onClick={() => setMenuOpen((o) => !o)}>
            {user?.email} ▾
          </button>
          {menuOpen && (
            <div className="menu">
              <button className="menu-item" onClick={handleLogout}>
                Log out
              </button>
            </div>
          )}
        </div>
      </header>
      <main className="main">{children}</main>
    </div>
  );
}
