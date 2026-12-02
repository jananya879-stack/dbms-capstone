class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}
const httpError = (status, message) => new HttpError(status, message);

// Express 4 does not catch rejected promises, so wrap every async handler.
const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/**
 * Copy only whitelisted keys from a request body (prevents mass assignment).
 * Strings are trimmed and empty strings become undefined, so optional fields
 * can be cleared. Keys absent from the body are left out entirely.
 */
function pick(body, fields) {
  const out = {};
  if (!body || typeof body !== "object") return out;
  for (const key of fields) {
    if (!(key in body)) continue;
    let value = body[key];
    if (typeof value === "string") {
      value = value.trim();
      if (value === "") value = undefined;
    }
    out[key] = value;
  }
  return out;
}

// router.param handler: reject malformed ids with a clear message.
function validateId(req, res, next, id) {
  if (!/^[a-f\d]{24}$/i.test(id)) return res.status(400).json({ message: "Invalid record id." });
  next();
}

module.exports = { HttpError, httpError, asyncRoute, pick, validateId };
