// Dependency-free auth: scrypt password check + HMAC-signed expiring tokens.
const crypto = require("crypto");

const b64url = (buf) => Buffer.from(buf).toString("base64url");
const sha256 = (s) => crypto.createHash("sha256").update(String(s)).digest();

function createAuth({ username, password, secret, ttlHours = 8 }) {
  const salt = crypto.randomBytes(16);
  const passwordHash = crypto.scryptSync(String(password), salt, 32);
  const usernameDigest = sha256(username);

  function verifyCredentials(inputUser, inputPass) {
    // Run both comparisons every time so timing does not reveal which one failed.
    const userOk = crypto.timingSafeEqual(sha256(inputUser ?? ""), usernameDigest);
    const passOk = crypto.timingSafeEqual(crypto.scryptSync(String(inputPass ?? ""), salt, 32), passwordHash);
    return userOk && passOk;
  }

  const sign = (data) => crypto.createHmac("sha256", secret).update(data).digest();

  function issueToken(user, now = Date.now()) {
    const payload = b64url(JSON.stringify({ u: user.username, r: user.role, exp: now + ttlHours * 3600 * 1000 }));
    return `${payload}.${b64url(sign(payload))}`;
  }

  function verifyToken(token, now = Date.now()) {
    if (typeof token !== "string") return null;
    const [payload, sig] = token.split(".");
    if (!payload || !sig) return null;
    const expected = sign(payload);
    const given = Buffer.from(sig, "base64url");
    if (given.length !== expected.length || !crypto.timingSafeEqual(given, expected)) return null;
    try {
      const data = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
      if (!data.exp || data.exp < now) return null;
      return { username: data.u, role: data.r };
    } catch {
      return null;
    }
  }

  return { verifyCredentials, issueToken, verifyToken };
}

module.exports = { createAuth };
