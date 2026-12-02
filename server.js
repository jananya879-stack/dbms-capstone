const mongoose = require("mongoose");
const config = require("./config");
const app = require("./app");
const { expireStale } = require("./services/inventory");

const maskUri = (uri) => uri.replace(/\/\/([^:/@]+):([^@]+)@/, "//$1:****@");

async function start() {
  config.warnings.forEach((w) => console.warn("! " + w));

  try {
    await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 10000 });
    console.log("MongoDB connected:", maskUri(config.MONGO_URI));
  } catch (err) {
    console.error("\nCould not connect to MongoDB:", err.message);
    if (config.USING_DEFAULT_URI) {
      console.error("MONGO_URI is not set, so the server tried a local MongoDB at 127.0.0.1:27017.");
      console.error("Either start a local MongoDB or copy .env.example to .env and set MONGO_URI (e.g. an Atlas connection string).");
    } else {
      console.error("Check the username/password in MONGO_URI and, for Atlas, that your IP is allowed under Network Access.");
    }
    process.exit(1);
  }

  // Mark expired units, now and then once every 15 minutes.
  const sweep = () => expireStale().catch((e) => console.error("Expiry sweep failed:", e.message));
  await sweep();
  setInterval(sweep, 15 * 60 * 1000).unref();

  const server = app.listen(config.PORT, () => console.log(`Blood Bank app running at http://localhost:${config.PORT}`));
  server.on("error", (err) => {
    console.error(err.code === "EADDRINUSE" ? `Port ${config.PORT} is already in use. Set a different PORT in .env.` : err);
    process.exit(1);
  });

  const shutdown = async () => {
    server.close();
    await mongoose.disconnect();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

start();
