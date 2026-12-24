import { useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../auth/useAuth.js";
import { FormField } from "../components/FormField.jsx";
import { FormError } from "../components/FormError.jsx";
import { AuthBrand } from "../components/AuthBrand.jsx";
import { toFormErrors } from "./formErrors.js";

export default function RegisterPage() {
  const { register } = useAuth();
  const location = useLocation();
  const [values, setValues] = useState({ name: "", email: "", password: "" });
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
      await register(values.name, values.email, values.password);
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
          <h1>Create an account</h1>
          {/* noValidate: the server's messages are shown instead of the browser's pop-ups */}
          <form className="form" onSubmit={handleSubmit} noValidate>
            <FormError message={banner} />
            <FormField
              id="name"
              label="Name"
              autoComplete="name"
              required
              maxLength={100}
              value={values.name}
              onChange={handleChange}
              error={fieldErrors.name}
            />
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
              autoComplete="new-password"
              required
              hint="At least 8 characters."
              value={values.password}
              onChange={handleChange}
              error={fieldErrors.password}
            />
            <button type="submit" className="button" disabled={submitting}>
              {submitting ? "Creating account…" : "Create account"}
            </button>
            <p className="form__footer">
              Already have an account?{" "}
              {/* Pass state on so "from" survives switching to login */}
              <Link to="/login" state={location.state}>
                Log in
              </Link>
            </p>
          </form>
        </div>
      </div>
    </main>
  );
}
