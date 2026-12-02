const express = require("express");
const { Hospital, BloodRequest } = require("../models");
const { asyncRoute, pick, httpError, validateId } = require("../lib/http");

const router = express.Router();
router.param("id", validateId);
const FIELDS = ["hospitalName", "contactPerson", "phone", "email", "address"];

router.get("/", asyncRoute(async (req, res) => {
  res.json(await Hospital.find().sort({ createdAt: -1 }));
}));

router.post("/", asyncRoute(async (req, res) => {
  res.status(201).json(await Hospital.create(pick(req.body, FIELDS)));
}));

router.put("/:id", asyncRoute(async (req, res) => {
  const hospital = await Hospital.findById(req.params.id);
  if (!hospital) throw httpError(404, "Hospital not found");
  hospital.set(pick(req.body, FIELDS));
  await hospital.save();
  res.json(hospital);
}));

router.delete("/:id", asyncRoute(async (req, res) => {
  const hospital = await Hospital.findById(req.params.id);
  if (!hospital) throw httpError(404, "Hospital not found");
  if (await BloodRequest.exists({ hospital: hospital._id })) {
    throw httpError(409, "This hospital has blood requests on record and cannot be deleted.");
  }
  await hospital.deleteOne();
  res.json({ success: true });
}));

module.exports = router;
