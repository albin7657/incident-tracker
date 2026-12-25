import { useCallback, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { listIncidents } from "../api/incidents.js";
import { listServices } from "../api/services.js";
import { useKeyedRequest } from "../hooks/useKeyedRequest.js";
import { SEVERITIES, SEVERITY_LABELS, STATUSES, STATUS_LABELS } from "../incidents/constants.js";
import { SeverityBadge, StatusBadge } from "../components/Badge.jsx";
import { FormField } from "../components/FormField.jsx";
import { FormError } from "../components/FormError.jsx";
import { formatDateTime } from "../utils/format.js";
import { errorMessage } from "./formErrors.js";

const OBJECT_ID = /^[a-f\d]{24}$/i;
const MAX_PAGE = 10000; // the server rejects higher pages

// Read filters from the URL, ignoring anything a hand-edited URL got wrong,
// so a typo doesn't turn into an error screen.
function readFilters(searchParams) {
  const status = searchParams.get("status") ?? "";
  const severity = searchParams.get("severity") ?? "";
  const service = searchParams.get("service") ?? "";
  const pageText = searchParams.get("page") ?? "";
  const pageNumber = /^\d+$/.test(pageText) ? Number(pageText) : 1;

  return {
    status: STATUSES.includes(status) ? status : "",
    severity: SEVERITIES.includes(severity) ? severity : "",
    service: OBJECT_ID.test(service) ? service : "",
    page: pageNumber >= 1 && pageNumber <= MAX_PAGE ? pageNumber : 1,
  };
}

const loadServices = (signal) => listServices({ signal }).then((body) => body.services);

export default function IncidentListPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { status, severity, service, page } = readFilters(searchParams);
  const hasFilters = Boolean(status || severity || service);
  // Bumped by Retry to load the same filters again
  const [attempt, setAttempt] = useState(0);

  const loadIncidents = useCallback(
    (signal) => listIncidents({ status, severity, service, page }, { signal }),
    [status, severity, service, page]
  );
  const incidents = useKeyedRequest(`${status}|${severity}|${service}|${page}|${attempt}`, loadIncidents);
  const services = useKeyedRequest("services", loadServices);

  // Filters and paging replace the history entry, so Back leaves the list
  function updateFilter(name, value) {
    const next = new URLSearchParams(searchParams);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete("page"); // a new filter starts at page 1
    setSearchParams(next, { replace: true });
  }

  function clearFilters() {
    setSearchParams({}, { replace: true });
  }

  function goToPage(number) {
    const next = new URLSearchParams(searchParams);
    if (number > 1) next.set("page", String(number));
    else next.delete("page");
    setSearchParams(next, { replace: true });
  }

  return (
    <section>
      <div className="page-header">
        <h1>Incidents</h1>
        <Link to="/incidents/new" className="button">
          Report incident
        </Link>
      </div>

      <div className="filters" role="search" aria-label="Filter incidents">
        <FormField
          as="select"
          id="filter-status"
          label="Status"
          value={status}
          onChange={(event) => updateFilter("status", event.target.value)}
        >
          <option value="">All statuses</option>
          {STATUSES.map((value) => (
            <option key={value} value={value}>
              {STATUS_LABELS[value]}
            </option>
          ))}
        </FormField>
        <FormField
          as="select"
          id="filter-severity"
          label="Severity"
          value={severity}
          onChange={(event) => updateFilter("severity", event.target.value)}
        >
          <option value="">All severities</option>
          {SEVERITIES.map((value) => (
            <option key={value} value={value}>
              {SEVERITY_LABELS[value]}
            </option>
          ))}
        </FormField>
        <FormField
          as="select"
          id="filter-service"
          label="Service"
          value={service}
          onChange={(event) => updateFilter("service", event.target.value)}
          hint={services.error ? "Couldn't load the services." : undefined}
        >
          <option value="">All services</option>
          {(services.data ?? []).map((item) => (
            <option key={item.id} value={item.id}>
              {item.name}
            </option>
          ))}
          {/* A filter from the URL that isn't in the list (still loading, failed, or unknown)
              must not look like "All services" */}
          {service && !(services.data ?? []).some((item) => item.id === service) && (
            <option value={service}>{services.loading ? "Loading…" : "Unknown service"}</option>
          )}
        </FormField>
        {hasFilters && (
          <button type="button" className="button button--secondary" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      <IncidentResults
        request={incidents}
        page={page}
        hasFilters={hasFilters}
        onRetry={() => setAttempt((n) => n + 1)}
        onClearFilters={clearFilters}
        onPage={goToPage}
      />
    </section>
  );
}

function IncidentResults({ request, page, hasFilters, onRetry, onClearFilters, onPage }) {
  if (request.loading) {
    return (
      <p role="status" className="state muted">
        Loading incidents…
      </p>
    );
  }

  if (request.error) {
    return (
      <div className="state stack">
        <FormError message={errorMessage(request.error, "Couldn't load the incidents.")} />
        <p>
          <button type="button" className="button" onClick={onRetry}>
            Retry
          </button>
        </p>
      </div>
    );
  }

  const { incidents, limit, total } = request.data;
  const totalPages = Math.max(1, Math.ceil(total / limit));

  if (incidents.length === 0) {
    if (total > 0) {
      return (
        <div className="state card">
          <p>No incidents on this page.</p>
          <p>
            <button type="button" className="button" onClick={() => onPage(1)}>
              Go to page 1
            </button>
          </p>
        </div>
      );
    }
    if (hasFilters) {
      return (
        <div className="state card">
          <p>No incidents match these filters.</p>
          <p>
            <button type="button" className="button" onClick={onClearFilters}>
              Clear filters
            </button>
          </p>
        </div>
      );
    }
    return (
      <div className="state card">
        <p>No incidents yet.</p>
        <p>
          <Link to="/incidents/new" className="button">
            Report the first incident
          </Link>
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="table-wrap">
        <table className="table">
          <caption className="visually-hidden">Incidents, newest first</caption>
          <thead>
            <tr>
              <th scope="col">Title</th>
              <th scope="col">Service</th>
              <th scope="col">Severity</th>
              <th scope="col">Status</th>
              <th scope="col">Created</th>
            </tr>
          </thead>
          <tbody>
            {incidents.map((incident) => (
              <tr key={incident.id}>
                <td>
                  <Link to={`/incidents/${incident.id}`}>{incident.title}</Link>
                </td>
                <td>{incident.service?.name ?? "—"}</td>
                <td>
                  <SeverityBadge severity={incident.severity} />
                </td>
                <td>
                  <StatusBadge status={incident.status} />
                </td>
                <td className="nowrap">
                  <time dateTime={incident.createdAt}>{formatDateTime(incident.createdAt)}</time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <nav className="pagination" aria-label="Pagination">
        <p className="muted">
          Page {page} of {totalPages} · {total} {total === 1 ? "incident" : "incidents"}
        </p>
        <div className="pagination__buttons">
          <button
            type="button"
            className="button button--secondary"
            onClick={() => onPage(page - 1)}
            disabled={page <= 1}
          >
            Previous
          </button>
          <button
            type="button"
            className="button button--secondary"
            onClick={() => onPage(page + 1)}
            disabled={page >= totalPages}
          >
            Next
          </button>
        </div>
      </nav>
    </>
  );
}
