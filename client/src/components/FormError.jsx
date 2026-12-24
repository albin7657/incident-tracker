// Errors that don't belong to one field: wrong password, email taken, server unreachable
export function FormError({ message }) {
  if (!message) return null;
  return (
    <p className="alert alert--error" role="alert">
      {message}
    </p>
  );
}
