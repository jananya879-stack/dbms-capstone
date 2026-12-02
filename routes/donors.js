const express = require("express");
const { Donor, Donation } = require("../models");
const { asyncRoute, pick, httpError, validateId } = require("../lib/http");

const router = express.Router();
router.param("id", validateId);
const FIELDS = ["donorName", "age", "gender", "bloodGroup", "phone", "email", "address"];

router.get("/", asyncRoute(async (req, res) => {
  res.json(await Donor.find().sort({ createdAt: -1 }));
}));

router.post("/", asyncRoute(async (req, res) => {
  res.status(201).json(await Donor.create(pick(req.body, FIELDS)));
}));

router.put("/:id", asyncRoute(async (req, res) => {
  const donor = await Donor.findById(req.params.id);
  if (!donor) throw httpError(404, "Donor not found");
  donor.set(pick(req.body, FIELDS));
  await donor.save(); // runs all validators
  res.json(donor);
}));

router.delete("/:id", asyncRoute(async (req, res) => {
  const donor = await Donor.findById(req.params.id);
  if (!donor) throw httpError(404, "Donor not found");
  if (await Donation.exists({ donor: donor._id })) {
    throw httpError(409, "This donor has donation history and cannot be deleted.");
  }
  await donor.deleteOne();
  res.json({ success: true });
}));

module.exports = router;
