const express = require("express");
const { Hospital, BloodRequest } = require("../models");
const { asyncRoute, pick, httpError, validateId } = require("../lib/http");
const { fulfillRequest } = require("../services/fulfillment");

const router = express.Router();
router.param("id", validateId);

router.get("/", asyncRoute(async (req, res) => {
  res.json(await BloodRequest.find().populate("hospital", "hospitalName phone").sort({ requestDate: -1 }));
}));

router.post("/", asyncRoute(async (req, res) => {
  const body = pick(req.body, ["hospital", "patientCode", "bloodGroup", "quantity", "urgency", "notes"]);
  if (!body.hospital || !/^[a-f\d]{24}$/i.test(String(body.hospital))) throw httpError(400, "Choose a hospital.");
  if (!(await Hospital.exists({ _id: body.hospital }))) throw httpError(404, "Hospital not found");
  if (body.quantity !== undefined) body.quantity = Number(body.quantity);
  const created = await BloodRequest.create(body);
  res.status(201).json(await created.populate("hospital", "hospitalName phone"));
}));

// Approve or reject. Fulfilled and rejected requests are closed.
router.patch("/:id/status", asyncRoute(async (req, res) => {
  const { status } = req.body || {};
  if (!["Approved", "Rejected"].includes(status)) throw httpError(400, "Status must be Approved or Rejected.");

  const allowedFrom = status === "Approved" ? ["Pending"] : ["Pending", "Approved"];
  const updated = await BloodRequest.findOneAndUpdate(
    { _id: req.params.id, requestStatus: { $in: allowedFrom }, locked: { $ne: true } },
    { $set: { requestStatus: status } },
    { new: true }
  );
  if (!updated) {
    const existing = await BloodRequest.findById(req.params.id);
    if (!existing) throw httpError(404, "Request not found");
    throw httpError(400, `A ${existing.requestStatus.toLowerCase()} request cannot be changed to ${status.toLowerCase()}.`);
  }
  res.json(updated);
}));

router.post("/:id/fulfill", asyncRoute(async (req, res) => {
  const distribution = await fulfillRequest(req.params.id, req.user?.username || "admin");
  res.json({ success: true, distribution });
}));

module.exports = router;
