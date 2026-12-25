import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { createIncident } from "../api/incidents.js";
import { createService, listServices } from "../api/services.js";
import { useKeyedRequest } from "../hooks/useKeyedRequest.js";
import { SEVERITIES, SEVERITY_LABELS } from "../incidents/constants.js";
import { FormField } from "../components/FormField.jsx";
import { FormError } from "../components/FormError.jsx";
import { toFormErrors } from "./formErrors.js";

const EMPTY_INCIDENT = { title: "", description: "", service: "", severity: "" };
const EMPTY_SERVICE = { name: "", description: "" };

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" });

export default function CreateIncidentPage() {
  const navigate = useNavigate();

  // The incident being typed. It lives here the whole time, so adding a service never loses it.
  const [values, setValues] = useState(EMPTY_INCIDENT);
  const [fieldErrors, setFieldErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false); // blocks a fast double submit before the button re-renders disabled

  // Services: loaded from the server, plus any added on this page
  const [servicesAttempt, setServicesAttempt] = useState(0);
  const loadServices = useCallback((signal) => listServices({ signal }).then((body) => body.services), []);
  const services = useKeyedRequest(`services|${servicesAttempt}`, loadServices);
  const [addedServices, setAddedServices] = useState([]);
  const loadedIds = new Set((services.data ?? []).map((item) => item.id));
  const serviceOptions = [...(services.data ?? []), ...addedServices.filter((item) => !loadedIds.has(item.id))].sort(
    byName
  );

  // The inline "add a service" section
  const [panelOpen, setPanelOpen] = useState(false);
  const [newService, setNewService] = useState(EMPTY_SERVICE);
  const [serviceFieldErrors, setServiceFieldErrors] = useState({});
  const [serviceBanner, setServiceBanner] = useState("");
  const [addingService, setAddingService] = useState(false);
  // Updated immediately (state isn't until the next render), so a fast double Enter sends one request
  const addingRef = useRef(false);

  // When the panel closes its buttons disappear, so focus is moved on purpose:
  // to the service select after adding, back to the "Add a service" button after Cancel.
  const serviceSelectRef = useRef(null);
  const addServiceToggleRef = useRef(null);
  const [focusRequest, setFocusRequest] = useState({ target: null, count: 0 });
  useEffect(() => {
    if (focusRequest.target === "select") serviceSelectRef.current?.focus();
    if (focusRequest.target === "toggle") addServiceToggleRef.current?.focus();
  }, [focusRequest]);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  // Panel inputs have prefixed ids; their server paths are "name" and "description"
  function handleServiceChange(event) {
    const field = event.target.name === "new-service-name" ? "name" : "description";
    const { value } = event.target;
    setNewService((current) => ({ ...current, [field]: value }));
    setServiceFieldErrors((current) => ({ ...current, [field]: undefined }));
  }

  function openPanel() {
    setPanelOpen(true);
  }

  function closePanel() {
    setPanelOpen(false);
    setNewService(EMPTY_SERVICE);
    setServiceFieldErrors({});
    setServiceBanner("");
  }

  async function addService() {
    if (addingRef.current) return;
    addingRef.current = true;
    setAddingService(true);
    setServiceFieldErrors({});
    setServiceBanner("");
    try {
      const { service } = await createService({
        name: newService.name,
        description: newService.description || undefined,
      });
      setAddedServices((current) => [...current, service]);
      setValues((current) => ({ ...current, service: service.id }));
      setFieldErrors((current) => ({ ...current, service: undefined }));
      closePanel();
      setFocusRequest((current) => ({ target: "select", count: current.count + 1 }));
    } catch (err) {
      if (err?.status === 409) {
        // "Service name already exists" has no details; it belongs to the name field
        setServiceFieldErrors({ name: err.message });
      } else {
        const { fields, banner: message } = toFormErrors(err);
        setServiceFieldErrors(fields);
        setServiceBanner(message);
      }
    } finally {
      addingRef.current = false;
      setAddingService(false);
    }
  }

  function cancelPanel() {
    closePanel();
    setFocusRequest((current) => ({ target: "toggle", count: current.count + 1 }));
  }

  // Enter in the add-service fields adds the service. preventDefault stops the browser's
  // implicit submit of the surrounding incident form. Ignored while an input method is
  // composing text (keyCode 229 covers Safari, which ends composition before this keydown),
  // and a second Enter during an add doesn't send another request.
  function handlePanelKeyDown(event) {
    if (event.key !== "Enter" || event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.target.tagName !== "INPUT") return;
    event.preventDefault();
    addService();
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setBanner("");
    setFieldErrors({});
    try {
      const { incident } = await createIncident(values);
      // replace: Back from the new incident doesn't return to a filled-in form
      navigate(`/incidents/${incident.id}`, { replace: true });
    } catch (err) {
      const { fields, banner: message } = toFormErrors(err);
      setFieldErrors(fields);
      setBanner(message);
      submittingRef.current = false;
      setSubmitting(false);
    }
  }

  return (
    <section>
      <div className="page-header">
        <h1>Report an incident</h1>
        <Link to="/incidents">Back to incidents</Link>
      </div>

      <div className="card">
        {/* noValidate: the server's messages are shown instead of the browser's pop-ups */}
        <form className="form" onSubmit={handleSubmit} noValidate>
          <FormError message={banner} />

          <FormField
            id="title"
            label="Title"
            required
            maxLength={120}
            hint="5 to 120 characters."
            value={values.title}
            onChange={handleChange}
            error={fieldErrors.title}
          />

          <FormField
            as="textarea"
            id="description"
            label="Description"
            required
            maxLength={2000}
            rows={5}
            value={values.description}
            onChange={handleChange}
            error={fieldErrors.description}
          />

          <div className="stack">
            <FormField
              as="select"
              id="service"
              label="Service"
              required
              ref={serviceSelectRef}
              value={values.service}
              onChange={handleChange}
              error={fieldErrors.service}
            >
              <option value="">{services.loading ? "Loading services…" : "Choose a service…"}</option>
              {serviceOptions.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </FormField>

            {services.error && (
              <p className="field__error">
                Couldn't load the services.{" "}
                <button type="button" className="link-button" onClick={() => setServicesAttempt((n) => n + 1)}>
                  Retry
                </button>
              </p>
            )}

            {!panelOpen && (
              <button type="button" className="link-button" ref={addServiceToggleRef} onClick={openPanel}>
                Service not listed? Add a service
              </button>
            )}

            {panelOpen && (
              // A fieldset, not a nested <form> (nested forms aren't valid HTML)
              <fieldset className="inline-panel" onKeyDown={handlePanelKeyDown}>
                <legend>Add a service</legend>
                <FormError message={serviceBanner} />
                <FormField
                  id="new-service-name"
                  label="Service name"
                  required
                  maxLength={100}
                  autoFocus
                  value={newService.name}
                  onChange={handleServiceChange}
                  error={serviceFieldErrors.name}
                />
                <FormField
                  id="new-service-description"
                  label="Service description (optional)"
                  maxLength={500}
                  value={newService.description}
                  onChange={handleServiceChange}
                  error={serviceFieldErrors.description}
                />
                <div className="inline-panel__actions">
                  <button type="button" className="button" onClick={addService} disabled={addingService}>
                    {addingService ? "Adding…" : "Add service"}
                  </button>
                  <button
                    type="button"
                    className="button button--secondary"
                    onClick={cancelPanel}
                    disabled={addingService}
                  >
                    Cancel
                  </button>
                </div>
              </fieldset>
            )}
          </div>

          <FormField
            as="select"
            id="severity"
            label="Severity"
            required
            value={values.severity}
            onChange={handleChange}
            error={fieldErrors.severity}
          >
            <option value="">Choose a severity…</option>
            {SEVERITIES.map((value) => (
              <option key={value} value={value}>
                {SEVERITY_LABELS[value]}
              </option>
            ))}
          </FormField>

          <div>
            <button type="submit" className="button" disabled={submitting}>
              {submitting ? "Creating…" : "Create incident"}
            </button>
          </div>
        </form>
      </div>
    </section>
  );
}
