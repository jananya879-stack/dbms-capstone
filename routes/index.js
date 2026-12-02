const express = require("express");
const mongoose = require("mongoose");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

// Public
router.get("/health", (req, res) => {
  const states = ["disconnected", "connected", "connecting", "disconnecting"];
  res.json({ status: "ok", database: states[mongoose.connection.readyState] || "unknown" });
});
router.use("/auth", require("./auth"));

// Everything below needs a valid token
router.use(requireAuth);

router.use("/dashboard", require("./dashboard"));
router.use("/donors", require("./donors"));
router.use("/donations", require("./donations"));
router.use("/inventory", require("./inventory"));
router.use("/hospitals", require("./hospitals"));
router.use("/requests", require("./requests"));
router.use("/distributions", require("./distributions"));

router.use((req, res) => res.status(404).json({ message: "Endpoint not found." }));

module.exports = router;
