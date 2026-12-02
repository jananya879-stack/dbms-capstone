const path = require("path");
const express = require("express");
const cors = require("cors");

const app = express();
app.disable("x-powered-by");

app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "same-origin",
  });
  next();
});
app.use(cors());
app.use(express.json({ limit: "100kb" }));

app.use("/api", require("./routes"));
app.use(express.static(path.join(__dirname, "../client")));

// Central error handler: turns database and validation errors into clear messages.
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.type === "entity.parse.failed") return res.status(400).json({ message: "Request body is not valid JSON." });

  if (err.name === "ValidationError") {
    const first = Object.values(err.errors)[0];
    return res.status(400).json({ message: first?.message || "Some fields are not valid." });
  }
  if (err.name === "CastError") return res.status(400).json({ message: `Invalid value for ${err.path}.` });

  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern || err.keyValue || {})[0] || "value";
    return res.status(409).json({ message: `A record with this ${field} already exists.` });
  }

  if (err.expose && err.status) return res.status(err.status).json({ message: err.message });

  console.error(err);
  res.status(500).json({ message: "Something went wrong on the server. Please try again." });
});

module.exports = app;
