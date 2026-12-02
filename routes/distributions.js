const express = require("express");
const { Distribution } = require("../models");
const { asyncRoute } = require("../lib/http");

const router = express.Router();

router.get("/", asyncRoute(async (req, res) => {
  res.json(
    await Distribution.find()
      .populate("hospital", "hospitalName")
      .populate("request", "patientCode urgency")
      .sort({ distributedAt: -1 })
      .limit(500)
  );
}));

module.exports = router;
