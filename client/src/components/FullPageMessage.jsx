import { useAuth } from "../auth/useAuth.js";

export function LoadingScreen() {
  return (
    <div className="centered-page">
      <p role="status">Loading…</p>
    </div>
  );
}

// The session couldn't be checked because the server didn't answer; the token is kept
export function OfflineScreen() {
  const { retry } = useAuth();
  return (
    <div className="centered-page">
      <div className="card auth-card">
        <h1>Can't reach the server</h1>
        <p role="alert">Your session couldn't be checked. Make sure the server is running, then try again.</p>
        <button type="button" className="button" onClick={retry}>
          Retry
        </button>
      </div>
    </div>
  );
}
