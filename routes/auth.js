const express = require("express");
const { auth, requireAuth } = require("../middleware/auth");
const { rateLimit } = require("../middleware/rateLimit");

const router = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: "Too many sign-in attempts. Try again in a few minutes." });

router.post("/login", loginLimiter, (req, res) => {
  const { username, password } = req.body || {};
  if (!auth.verifyCredentials(username, password)) {
    return res.status(401).json({ message: "Incorrect username or password." });
  }
  const user = { username: String(username), role: "admin" };
  res.json({ token: auth.issueToken(user), user });
});

router.get("/me", requireAuth, (req, res) => res.json({ user: req.user }));

module.exports = router;
