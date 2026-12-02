const { createAuth } = require("../lib/auth");
const config = require("../config");

const auth = createAuth({
  username: config.ADMIN_USERNAME,
  password: config.ADMIN_PASSWORD,
  secret: config.JWT_SECRET,
  ttlHours: config.TOKEN_TTL_HOURS,
});

function requireAuth(req, res, next) {
  const header = req.headers.authorization || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : null;
  const user = auth.verifyToken(token);
  if (!user) return res.status(401).json({ message: "Please sign in to continue." });
  req.user = user;
  next();
}

module.exports = { auth, requireAuth };
