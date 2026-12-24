import { Link, useParams } from "react-router-dom";

export default function IncidentDetailPage() {
  const { id } = useParams();
  return (
    <section>
      <h1>Incident</h1>
      <p>
        Details, timeline, status changes and notes for incident <code>{id}</code> are coming next.
      </p>
      <Link to="/incidents">Back to incidents</Link>
    </section>
  );
}
