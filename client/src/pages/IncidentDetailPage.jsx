import { useCallback, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { addNote, changeStatus, getIncident } from "../api/incidents.js";
import { useKeyedRequest } from "../hooks/useKeyedRequest.js";
import { NEXT_STATUS, NEXT_STATUS_LABEL, TIMELINE_LABELS } from "../incidents/constants.js";
import { SeverityBadge, StatusBadge } from "../components/Badge.jsx";
import { FormField } from "../components/FormField.jsx";
import { FormError } from "../components/FormError.jsx";
import { formatDateTime } from "../utils/format.js";
import { errorMessage, toFormErrors } from "./formErrors.js";

export default function IncidentDetailPage() {
  const { id } = useParams();
  // key: moving to another incident starts with fresh banners and forms
  return <IncidentDetail key={id} id={id} />;
}

// The more recently updated of two copies of the same incident; on a tie, `b` (the loaded one)
function newestIncident(a, b) {
  if (!a) return b;
  if (!b) return a;
  return new Date(a.updatedAt) > new Date(b.updatedAt) ? a : b;
}

function IncidentDetail({ id }) {
  // Bumped to load the incident again (Retry, or after someone else changed its status)
  const [reload, setReload] = useState(0);
  const requestKey = `${id}|${reload}`;
  const load = useCallback((signal) => getIncident(id, { signal }).then((body) => body.incident), [id]);
  const request = useKeyedRequest(requestKey, load);

  // The newest incident returned by a status change or note. Responses can overlap (a note
  // sent while a status change or reload is in flight), so every copy is compared by
  // updatedAt and the newest wins. This component is keyed by id, so all copies are the same
  // incident; while reloading, the last loaded copy keeps the page and any message on screen.
  const [updated, setUpdated] = useState(null);
  const loaded = request.loading ? request.previousData : request.data;
  const incident = newestIncident(updated, loaded);

  const [statusBanner, setStatusBanner] = useState("");
  const [changingStatus, setChangingStatus] = useState(false);
  const changingRef = useRef(false);

  const [note, setNote] = useState("");
  const [noteErrors, setNoteErrors] = useState({});
  const [noteBanner, setNoteBanner] = useState("");
  const [addingNote, setAddingNote] = useState(false);
  const addingNoteRef = useRef(false);

  if (request.loading && !incident) {
    return (
      <p role="status" className="state muted">
        Loading incident…
      </p>
    );
  }

  if (request.error) {
    // 400 (not a valid ID) and 404 (no such incident) both mean "not found" to the reader
    if (request.error.status === 400 || request.error.status === 404) {
      return (
        <section className="state card">
          <h1>Incident not found</h1>
          <p>It may have been mistyped, or it doesn't exist.</p>
          <p>
            <Link to="/incidents">Back to incidents</Link>
          </p>
        </section>
      );
    }
    return (
      <section className="state stack">
        <h1>Incident</h1>
        <FormError message={errorMessage(request.error, "Couldn't load the incident.")} />
        <p>
          <button type="button" className="button" onClick={() => setReload((n) => n + 1)}>
            Retry
          </button>
        </p>
      </section>
    );
  }

  const nextStatus = NEXT_STATUS[incident.status];
  const timeline = [...(incident.timeline ?? [])].sort((a, b) => new Date(a.at) - new Date(b.at));

  async function handleAdvance() {
    if (!nextStatus || changingRef.current) return;
    changingRef.current = true;
    setChangingStatus(true);
    setStatusBanner("");
    try {
      const body = await changeStatus(id, nextStatus);
      setUpdated((previous) => newestIncident(previous, body.incident));
    } catch (err) {
      setStatusBanner(errorMessage(err, "Couldn't change the status."));
      // 400: the status moved on (someone else changed it). Load the incident again so the
      // right next step is offered; the message stays on screen.
      if (err?.status === 400) setReload((n) => n + 1);
    } finally {
      changingRef.current = false;
      setChangingStatus(false);
    }
  }

  async function handleAddNote(event) {
    event.preventDefault();
    if (addingNoteRef.current) return;
    addingNoteRef.current = true;
    setAddingNote(true);
    setNoteErrors({});
    setNoteBanner("");
    try {
      const body = await addNote(id, note);
      setUpdated((previous) => newestIncident(previous, body.incident));
      setNote("");
    } catch (err) {
      const { fields, banner } = toFormErrors(err);
      setNoteErrors(fields);
      setNoteBanner(banner);
    } finally {
      addingNoteRef.current = false;
      setAddingNote(false);
    }
  }

  return (
    <article className="stack">
      <div className="page-header">
        <h1>{incident.title}</h1>
        <Link to="/incidents">Back to incidents</Link>
      </div>

      <div className="card">
        <div className="detail-badges">
          <StatusBadge status={incident.status} />
          <SeverityBadge severity={incident.severity} />
        </div>

        <dl className="detail-grid">
          <div>
            <dt>Service</dt>
            <dd>{incident.service?.name ?? "—"}</dd>
          </div>
          <div>
            <dt>Reported by</dt>
            <dd>{incident.createdBy?.name ?? "—"}</dd>
          </div>
          <div>
            <dt>Created</dt>
            <dd>
              <time dateTime={incident.createdAt}>{formatDateTime(incident.createdAt)}</time>
            </dd>
          </div>
          <div>
            <dt>Last updated</dt>
            <dd>
              <time dateTime={incident.updatedAt}>{formatDateTime(incident.updatedAt)}</time>
            </dd>
          </div>
          <div>
            <dt>Resolved</dt>
            <dd>
              {incident.resolvedAt ? (
                <time dateTime={incident.resolvedAt}>{formatDateTime(incident.resolvedAt)}</time>
              ) : (
                "Not yet"
              )}
            </dd>
          </div>
        </dl>

        <h2>Description</h2>
        <p className="pre-wrap">{incident.description}</p>
      </div>

      <section className="card stack" aria-labelledby="status-heading">
        <h2 id="status-heading">Status</h2>
        <FormError message={statusBanner} />
        {request.loading && (
          <p role="status" className="muted">
            Refreshing…
          </p>
        )}
        {nextStatus ? (
          <div>
            <button
              type="button"
              className="button"
              onClick={handleAdvance}
              disabled={changingStatus || request.loading}
            >
              {changingStatus ? "Saving…" : NEXT_STATUS_LABEL[nextStatus]}
            </button>
          </div>
        ) : (
          <p className="muted">This incident is resolved.</p>
        )}
      </section>

      <section className="card" aria-labelledby="timeline-heading">
        <h2 id="timeline-heading">Timeline</h2>
        {timeline.length === 0 ? (
          <p className="muted">No activity yet.</p>
        ) : (
          <ol className="timeline">
            {timeline.map((entry, index) => (
              <li key={`${entry.at}-${index}`}>
                <p className="timeline__meta">
                  <strong>{TIMELINE_LABELS[entry.type] ?? entry.type}</strong> · {entry.user?.name ?? "Unknown user"} ·{" "}
                  <time dateTime={entry.at}>{formatDateTime(entry.at)}</time>
                </p>
                <p className="timeline__message pre-wrap">{entry.message}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <section className="card" aria-labelledby="note-heading">
        <h2 id="note-heading">Add a note</h2>
        {/* noValidate: the server's messages are shown instead of the browser's pop-ups */}
        <form className="form" onSubmit={handleAddNote} noValidate>
          <FormError message={noteBanner} />
          <FormField
            as="textarea"
            id="note-message"
            label="Note"
            required
            maxLength={1000}
            rows={3}
            hint="Up to 1000 characters."
            value={note}
            onChange={(event) => {
              setNote(event.target.value);
              setNoteErrors({});
            }}
            error={noteErrors.message}
          />
          <div>
            <button type="submit" className="button" disabled={addingNote}>
              {addingNote ? "Adding…" : "Add note"}
            </button>
          </div>
        </form>
      </section>
    </article>
  );
}
