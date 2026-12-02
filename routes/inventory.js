const express = require("express");
const { BloodInventory } = require("../models");
const { asyncRoute, httpError, validateId } = require("../lib/http");
const { expireStale } = require("../services/inventory");

const router = express.Router();
router.param("id", validateId);

router.get("/", asyncRoute(async (req, res) => {
  await expireStale();
  res.json(await BloodInventory.find().populate("donor", "donorName").sort({ expiryDate: 1 }));
}));

// Remove a unit from stock (damaged, contaminated, recalled...).
router.patch("/:id/discard", asyncRoute(async (req, res) => {
  const unit = await BloodInventory.findOneAndUpdate(
    { _id: req.params.id, status: "Available" },
    { $set: { status: "Discarded" } },
    { new: true }
  );
  if (!unit) throw httpError(400, "Only units that are currently available can be discarded.");
  res.json(unit);
}));

module.exports = router;
