export function notFound(req, res) {
  res.status(404).json({ error: { message: "Route not found" } });
}

// Express recognises an error handler by its 4 arguments
export function errorHandler(err, req, res, next) {
  const status = err.status || 500;
  if (status >= 500) {
    console.error(err);
    return res.status(status).json({ error: { message: "Something went wrong" } });
  }
  const error = { message: err.message };
  if (err.details !== undefined) error.details = err.details;
  res.status(status).json({ error });
}
