// App name and tagline shown above the login and register cards.
// Not a heading: each page's own <h1> (Log in / Create an account) stays the page title.
export function AuthBrand() {
  return (
    <div className="auth-brand">
      <p className="auth-brand__name">Incident Tracker</p>
      <p className="auth-brand__tagline">Track outages from report to resolution</p>
    </div>
  );
}
