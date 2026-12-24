import { Link, NavLink, Outlet } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";

const NAV_ITEMS = [
  { to: "/", label: "Dashboard" },
  { to: "/incidents", label: "Incidents" },
  { to: "/incidents/new", label: "New incident" },
];

export function Layout() {
  const { user, logout } = useAuth();

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to main content
      </a>
      <header className="app-header">
        <div className="app-header__inner">
          <Link to="/" className="app-header__brand">
            Incident Tracker
          </Link>
          <nav className="app-nav" aria-label="Main">
            <ul>
              {NAV_ITEMS.map(({ to, label }) => (
                <li key={to}>
                  {/* end: only the exact path is "current", so New incident doesn't also mark Incidents */}
                  <NavLink to={to} end>
                    {label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="app-header__user">
            <span>
              <span className="visually-hidden">Logged in as </span>
              {user?.name}
            </span>
            <button type="button" className="button button--secondary" onClick={logout}>
              Log out
            </button>
          </div>
        </div>
      </header>
      <main id="main" className="app-main" tabIndex={-1}>
        <Outlet />
      </main>
    </>
  );
}
