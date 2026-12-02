const express = require("express");
const { Donor, Donation } = require("../models");
const { asyncRoute, pick, httpError } = require("../lib/http");
const { recordDonation } = require("../services/donations");
const { MIN_DONATION_GAP_DAYS, DAY_MS, addDays } = require("../lib/blood");

const router = express.Router();

router.get("/", asyncRoute(async (req, res) => {
  res.json(await Donation.find().populate("donor", "donorName phone").sort({ donationDate: -1 }).limit(500));
}));

router.post("/", asyncRoute(async (req, res) => {
  const body = pick(req.body, ["donor", "donationDate", "quantity", "notes"]);
  if (!body.donor || !/^[a-f\d]{24}$/i.test(String(body.donor))) throw httpError(400, "Choose a donor.");

  const donor = await Donor.findById(body.donor);
  if (!donor) throw httpError(404, "Donor not found");

  const date = body.donationDate ? new Date(body.donationDate) : new Date();
  if (Number.isNaN(date.getTime())) throw httpError(400, "Donation date is not valid.");
  if (date.getTime() > Date.now() + DAY_MS) throw httpError(400, "Donation date cannot be in the future.");

  const quantity = body.quantity === undefined ? 1 : Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 2) throw httpError(400, "Units collected must be 1 or 2.");

  if (donor.lastDonationDate) {
    const gapMs = Math.abs(date - donor.lastDonationDate);
    if (gapMs < MIN_DONATION_GAP_DAYS * DAY_MS) {
      const next = addDays(donor.lastDonationDate, MIN_DONATION_GAP_DAYS).toISOString().slice(0, 10);
      throw httpError(400, `${donor.donorName} donated recently. The minimum gap is ${MIN_DONATION_GAP_DAYS} days (eligible from ${next}).`);
    }
  }

  res.status(201).json(await recordDonation(donor, { date, quantity, notes: body.notes }));
}));

module.exports = router;
