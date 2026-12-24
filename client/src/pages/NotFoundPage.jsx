import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <main id="main" className="centered-page">
      <div className="card auth-card">
        <h1>Page not found</h1>
        <p>There's nothing at this address.</p>
        <Link to="/">Go to the dashboard</Link>
      </div>
    </main>
  );
}
