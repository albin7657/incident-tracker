import { Link } from "react-router-dom";

export default function IncidentListPage() {
  return (
    <section>
      <h1>Incidents</h1>
      <p>The incident list, with filters and pages, is coming next.</p>
      <Link to="/incidents/new">Report a new incident</Link>
    </section>
  );
}
