import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import { FormField } from "../components/FormField.jsx";
import { FormError } from "../components/FormError.jsx";
import { AuthBrand } from "../components/AuthBrand.jsx";
import { toFormErrors } from "./formErrors.js";

export default function LoginPage() {
  const { login, sessionExpired } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState({ email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState({});
  const [banner, setBanner] = useState("");
  const [submitting, setSubmitting] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setValues((current) => ({ ...current, [name]: value }));
    setFieldErrors((current) => ({ ...current, [name]: undefined }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setBanner("");
    setFieldErrors({});
    try {
      // On success PublicOnlyRoute redirects; this page doesn't navigate itself
      await login(values.email, values.password);
    } catch (err) {
      const { fields, banner: message } = toFormErrors(err);
      setFieldErrors(fields);
      setBanner(message);
      setSubmitting(false);
    }
  }

  return (
    <main id="main" className="centered-page">
      <div className="auth-card">
        <AuthBrand />
        <div className="card">
          <h1>Log in</h1>
          {/* noValidate: the server's messages are shown instead of the browser's pop-ups */}
          <form className="form" onSubmit={handleSubmit} noValidate>
            {sessionExpired && (
              <p className="alert alert--info" role="status">
                Your session has expired. Please log in again.
              </p>
            )}
            <FormError message={banner} />
            <FormField
              id="email"
              label="Email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
              value={values.email}
              onChange={handleChange}
              error={fieldErrors.email}
            />
            <FormField
              id="password"
              label="Password"
              type="password"
              autoComplete="current-password"
              required
              value={values.password}
              onChange={handleChange}
              error={fieldErrors.password}
            />
            <button type="submit" className="button" disabled={submitting}>
              {submitting ? "Logging in…" : "Log in"}
            </button>
            <p className="form__footer">
              No account yet?{" "}
              {/* Pass state on so "from" survives switching to register */}
              <Link to="/register" state={location.state}>
                Create one
              </Link>
            </p>
          </form>
        </div>
      </div>
    </main>
  );
}
