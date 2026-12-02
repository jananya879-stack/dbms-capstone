require("dotenv").config();
const crypto = require("crypto");

const env = process.env;
const warnings = [];

let jwtSecret = env.JWT_SECRET;
if (!jwtSecret) {
  jwtSecret = crypto.randomBytes(32).toString("hex");
  warnings.push("JWT_SECRET is not set. A temporary one was generated, so everyone is signed out whenever the server restarts.");
}

const adminUsername = env.ADMIN_USERNAME || "admin";
const adminPassword = env.ADMIN_PASSWORD || "BloodBank@123";
if (!env.ADMIN_PASSWORD) warnings.push("ADMIN_PASSWORD is not set. Using the demo password. Change it before deploying.");

module.exports = {
  PORT: Number(env.PORT) || 5000,
  MONGO_URI: env.MONGO_URI || "mongodb://127.0.0.1:27017/bloodbank",
  USING_DEFAULT_URI: !env.MONGO_URI,
  JWT_SECRET: jwtSecret,
  TOKEN_TTL_HOURS: Number(env.TOKEN_TTL_HOURS) || 8,
  ADMIN_USERNAME: adminUsername,
  ADMIN_PASSWORD: adminPassword,
  warnings,
};
