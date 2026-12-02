const { BloodInventory } = require("../models");

// Units past their expiry date must never be issued. Mark them Expired in the
// database so reports and the UI agree with what the queries already exclude.
async function expireStale() {
  const res = await BloodInventory.updateMany(
    { status: { $in: ["Available", "Reserved"] }, expiryDate: { $lte: new Date() } },
    { $set: { status: "Expired" } }
  );
  return res.modifiedCount || 0;
}

async function sumUnits(match) {
  const rows = await BloodInventory.aggregate([
    { $match: match },
    { $group: { _id: null, units: { $sum: "$quantity" } } },
  ]);
  return rows[0]?.units || 0;
}

module.exports = { expireStale, sumUnits };
