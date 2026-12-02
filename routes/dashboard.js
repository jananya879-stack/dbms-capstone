const express = require("express");
const { Donor, Hospital, BloodRequest, Donation, BloodInventory } = require("../models");
const { asyncRoute } = require("../lib/http");
const { expireStale, sumUnits } = require("../services/inventory");
const {
  BLOOD_GROUPS, MIN_DONATION_GAP_DAYS, EXPIRING_SOON_DAYS, LOW_STOCK_UNITS,
  CRITICAL_STOCK_UNITS, DAY_MS, stockLevel,
} = require("../lib/blood");

const router = express.Router();

router.get("/", asyncRoute(async (req, res) => {
  await expireStale();
  const now = new Date();
  const available = { status: "Available", expiryDate: { $gt: now } };
  const soon = new Date(now.getTime() + EXPIRING_SOON_DAYS * DAY_MS);
  const eligibleCutoff = new Date(now.getTime() - MIN_DONATION_GAP_DAYS * DAY_MS);

  const [
    donors, eligibleDonors, hospitals, pendingRequests, urgentRequests,
    units, expiringSoon, expired, groupRows, recentRequests, recentDonations,
  ] = await Promise.all([
    Donor.countDocuments(),
    Donor.countDocuments({ $or: [{ lastDonationDate: { $exists: false } }, { lastDonationDate: null }, { lastDonationDate: { $lte: eligibleCutoff } }] }),
    Hospital.countDocuments(),
    BloodRequest.countDocuments({ requestStatus: "Pending" }),
    BloodRequest.countDocuments({ requestStatus: { $in: ["Pending", "Approved"] }, urgency: { $in: ["Urgent", "Critical"] } }),
    sumUnits(available),
    sumUnits({ ...available, expiryDate: { $gt: now, $lte: soon } }),
    sumUnits({ status: "Expired" }),
    BloodInventory.aggregate([{ $match: available }, { $group: { _id: "$bloodGroup", units: { $sum: "$quantity" } } }]),
    BloodRequest.find().populate("hospital", "hospitalName").sort({ requestDate: -1 }).limit(5),
    Donation.find().populate("donor", "donorName").sort({ donationDate: -1 }).limit(5),
  ]);

  const byGroup = Object.fromEntries(groupRows.map((g) => [g._id, g.units]));
  const groups = BLOOD_GROUPS.map((bloodGroup) => {
    const n = byGroup[bloodGroup] || 0;
    return { bloodGroup, units: n, level: stockLevel(n) };
  });

  res.json({
    donors, eligibleDonors, hospitals, pendingRequests, urgentRequests,
    units, expiringSoon, expired, groups, recentRequests, recentDonations,
    thresholds: { low: LOW_STOCK_UNITS, critical: CRITICAL_STOCK_UNITS, expiringDays: EXPIRING_SOON_DAYS },
  });
}));

module.exports = router;
