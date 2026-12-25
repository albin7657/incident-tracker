import { useCallback, useState } from "react";
import { Link } from "react-router-dom";
import { getDashboard } from "../api/dashboard.js";
import { useKeyedRequest } from "../hooks/useKeyedRequest.js";
import { SEVERITIES, SEVERITY_LABELS, STATUSES, STATUS_LABELS } from "../incidents/constants.js";
import { FormError } from "../components/FormError.jsx";
import { formatDuration } from "../utils/format.js";
import { errorMessage } from "./formErrors.js";

const minutesFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 });

export default function DashboardPage() {
  // Bumped by Retry to load again
  const [attempt, setAttempt] = useState(0);
  const load = useCallback((signal) => getDashboard({ signal }), []);
  const request = useKeyedRequest(`dashboard|${attempt}`, load);

  return (
    <section>
      <div className="page-header">
        <h1>Dashboard</h1>
        <Link to="/incidents/new" className="button">
          Report incident
        </Link>
      </div>
      <DashboardContent request={request} onRetry={() => setAttempt((n) => n + 1)} />
    </section>
  );
}

function DashboardContent({ request, onRetry }) {
  if (request.loading) {
    return (
      <p role="status" className="state muted">
        Loading dashboard…
      </p>
    );
  }

  if (request.error) {
    return (
      <div className="state stack">
        <FormError message={errorMessage(request.error, "Couldn't load the dashboard.")} />
        <p>
          <button type="button" className="button" onClick={onRetry}>
            Retry
          </button>
        </p>
      </div>
    );
  }

  const { total, byStatus, bySeverity, averageResolutionMs } = request.data;

  return (
    <>
      <div className="stat-grid">
        <div className="card stat">
          <p className="stat__label">Total incidents</p>
          <p className="stat__value">{total}</p>
        </div>
        <div className="card stat">
          <p className="stat__label">Average time to resolve</p>
          {averageResolutionMs == null ? (
            <p className="stat__note">No resolved incidents yet</p>
          ) : (
            <p
              className="stat__value"
              title={`${minutesFormat.format(averageResolutionMs / 60000)} minutes`}
            >
              {formatDuration(averageResolutionMs)}
            </p>
          )}
        </div>
      </div>

      {total === 0 ? (
        <div className="state card">
          <p>No incidents yet.</p>
          <p>
            <Link to="/incidents/new" className="button">
              Report the first incident
            </Link>
          </p>
        </div>
      ) : (
        <div className="dashboard-grid">
          <CountBars
            title="By status"
            values={STATUSES}
            labels={STATUS_LABELS}
            counts={byStatus}
            total={total}
            param="status"
          />
          <CountBars
            title="By severity"
            values={SEVERITIES}
            labels={SEVERITY_LABELS}
            counts={bySeverity}
            total={total}
            param="severity"
          />
        </div>
      )}
    </>
  );
}

// One card: a row per value in the design's order, each linking to the filtered incident list.
// The bar is its share of the total; the row's text carries every number, so the bar is
// decorative for screen readers.
function CountBars({ title, values, labels, counts, total, param }) {
  const headingId = `${param}-breakdown`;
  return (
    <section className="card" aria-labelledby={headingId}>
      <h2 id={headingId}>{title}</h2>
      <ul className="bar-list">
        {values.map((value) => {
          const count = counts?.[value] ?? 0;
          const share = total > 0 ? (count / total) * 100 : 0;
          const percent = Math.round(share);
          const label = labels[value];
          return (
            <li key={value}>
              <Link
                className="bar-list__row"
                to={`/incidents?${param}=${value}`}
                aria-label={`${label}, ${count} ${count === 1 ? "incident" : "incidents"}, ${percent}%`}
              >
                <span className="bar-list__name">{label}</span>
                <span className="bar-list__track" aria-hidden="true">
                  <span className="bar-list__bar" style={{ width: `${share}%` }} />
                </span>
                <span className="bar-list__count">
                  {count} <span className="bar-list__share">· {percent}%</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
