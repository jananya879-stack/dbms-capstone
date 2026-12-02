const { Donation, BloodInventory } = require("../models");
const { SHELF_LIFE_DAYS, addDays } = require("../lib/blood");

/**
 * Record a donation and add the collected blood to inventory.
 * If the inventory write fails the donation is removed again so the two
 * collections never disagree.
 */
async function recordDonation(donor, { date, quantity = 1, notes }) {
  const donation = await Donation.create({
    donor: donor._id, bloodGroup: donor.bloodGroup, quantity, donationDate: date, notes,
  });
  try {
    await BloodInventory.create({
      donation: donation._id, donor: donor._id, source: "Donation",
      bloodGroup: donor.bloodGroup, quantity,
      collectionDate: date, expiryDate: addDays(date, SHELF_LIFE_DAYS), status: "Available",
    });
    if (!donor.lastDonationDate || donor.lastDonationDate < date) {
      donor.lastDonationDate = date;
      await donor.save();
    }
  } catch (err) {
    await BloodInventory.deleteMany({ donation: donation._id });
    await Donation.deleteOne({ _id: donation._id });
    throw err;
  }
  return donation;
}

module.exports = { recordDonation };
