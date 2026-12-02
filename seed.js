// Fills the database with realistic demo data using the same models and rules
// as the app. Usage:  npm run seed          (only fills empty collections)
//                     npm run seed:reset    (wipes everything first)
const mongoose = require("mongoose");
const config = require("./config");
const { Donor, Donation, BloodInventory, Hospital, BloodRequest, Distribution } = require("./models");
const { recordDonation } = require("./services/donations");
const { fulfillRequest } = require("./services/fulfillment");
const { expireStale } = require("./services/inventory");
const { SHELF_LIFE_DAYS, addDays } = require("./lib/blood");

const daysAgo = (n) => addDays(new Date(), -n);

const donors = [
  ["Aarav Sharma", 24, "Male", "O+", "9876501001", "aarav.sharma@example.com", "Rohini, Delhi", [12]],
  ["Priya Verma", 28, "Female", "A+", "9876501002", "priya.verma@example.com", "Sector 29, Gurugram", [20]],
  ["Kabir Singh", 32, "Male", "B-", "9876501003", "kabir.singh@example.com", "Dwarka, Delhi", [33]],
  ["Ananya Rao", 22, "Female", "AB+", "9876501004", "ananya.rao@example.com", "Sector 62, Noida", [75, 9]],
  ["Rohan Mehta", 35, "Male", "O-", "9876501005", "rohan.mehta@example.com", "Saket, Delhi", [6]],
  ["Sneha Iyer", 29, "Female", "A-", "9876501006", "sneha.iyer@example.com", "Indirapuram, Ghaziabad", [27]],
  ["Vikram Chauhan", 41, "Male", "B+", "9876501007", "vikram.chauhan@example.com", "Karol Bagh, Delhi", [3]],
  ["Meera Nair", 26, "Female", "AB-", "9876501008", "meera.nair@example.com", "Vasant Kunj, Delhi", [18]],
  ["Imran Qureshi", 37, "Male", "O+", "9876501009", "imran.qureshi@example.com", "Jamia Nagar, Delhi", [61]],
  ["Divya Kapoor", 31, "Female", "B+", "9876501010", "divya.kapoor@example.com", "Sector 15, Faridabad", [44]], // this unit has expired
  ["Arjun Malhotra", 27, "Male", "A+", "9876501011", "arjun.malhotra@example.com", "Lajpat Nagar, Delhi", []],
  ["Tanvi Joshi", 23, "Female", "O+", "9876501012", "tanvi.joshi@example.com", "Pitampura, Delhi", []],
];

const hospitals = [
  ["City Care Hospital", "Dr. Mehta", "9811102001", "care@citycare.example.com", "Connaught Place, Delhi"],
  ["LifeLine Medical Centre", "Dr. Khan", "9811102002", "lifeline@lifeline.example.com", "Sector 44, Gurugram"],
  ["Sunrise Children's Hospital", "Dr. Bansal", "9811102003", "blood@sunrise.example.com", "Sector 18, Noida"],
  ["Apex Trauma Institute", "Dr. Fernandes", "9811102004", "bloodbank@apex.example.com", "Mathura Road, Delhi"],
];

// Units collected at blood donation camps (no individual donor record).
const campBatches = [
  ["O+", 6, 4], ["A+", 4, 8], ["B+", 3, 11], ["O-", 1, 5], ["B-", 1, 14], ["AB+", 2, 6], ["A-", 2, 16],
];

async function seed() {
  await mongoose.connect(config.MONGO_URI, { serverSelectionTimeoutMS: 10000 });

  if (process.argv.includes("--reset")) {
    await Promise.all([Donor, Donation, BloodInventory, Hospital, BloodRequest, Distribution].map((m) => m.deleteMany({})));
    await Promise.all([Donor, Donation, BloodInventory, Hospital, BloodRequest, Distribution].map((m) => m.syncIndexes()));
    console.log("Existing data removed.");
  }

  if ((await Hospital.countDocuments()) === 0) {
    await Hospital.insertMany(hospitals.map(([hospitalName, contactPerson, phone, email, address]) => ({ hospitalName, contactPerson, phone, email, address })));
    console.log(`Added ${hospitals.length} hospitals.`);
  }

  if ((await Donor.countDocuments()) === 0) {
    for (const [donorName, age, gender, bloodGroup, phone, email, address, donated] of donors) {
      const donor = await Donor.create({ donorName, age, gender, bloodGroup, phone, email, address });
      for (const d of donated.sort((a, b) => b - a)) await recordDonation(donor, { date: daysAgo(d), quantity: 1, notes: "Whole blood, routine donation" });
    }
    console.log(`Added ${donors.length} donors with donation history.`);
  }

  if ((await BloodInventory.countDocuments({ source: /camp/i })) === 0) {
    await BloodInventory.insertMany(campBatches.map(([bloodGroup, quantity, ageDays]) => ({
      source: "Blood camp", bloodGroup, quantity,
      collectionDate: daysAgo(ageDays), expiryDate: addDays(daysAgo(ageDays), SHELF_LIFE_DAYS), status: "Available",
    })));
    console.log("Added blood camp batches.");
  }

  if ((await BloodRequest.countDocuments()) === 0) {
    const h = Object.fromEntries((await Hospital.find()).map((x) => [x.hospitalName, x._id]));
    const mk = (hospital, patientCode, bloodGroup, quantity, urgency, requestStatus, extra = {}) =>
      ({ hospital: h[hospital], patientCode, bloodGroup, quantity, urgency, requestStatus, ...extra });

    const created = await BloodRequest.insertMany([
      mk("Apex Trauma Institute", "PT-2042", "O-", 2, "Critical", "Pending", { notes: "Road accident, emergency theatre", requestDate: daysAgo(0) }),
      mk("City Care Hospital", "PT-2041", "B+", 3, "Urgent", "Pending", { requestDate: daysAgo(1) }),
      mk("LifeLine Medical Centre", "PT-2038", "A+", 2, "Normal", "Approved", { requestDate: daysAgo(2) }),
      mk("Sunrise Children's Hospital", "PT-2036", "AB+", 1, "Normal", "Pending", { requestDate: daysAgo(3) }),
      mk("City Care Hospital", "PT-2029", "A+", 1, "Normal", "Pending", { requestDate: daysAgo(6) }),
      mk("LifeLine Medical Centre", "PT-2025", "B-", 2, "Normal", "Rejected", { notes: "Duplicate of PT-2024", requestDate: daysAgo(8) }),
    ]);
    // Fulfil one through the real service so a genuine distribution record exists.
    await fulfillRequest(created[4]._id, "admin");
    console.log("Added blood requests and one distribution.");
  }

  const expired = await expireStale();
  if (expired) console.log(`Marked ${expired} expired unit batch(es).`);
  console.log("Seed complete.");
  await mongoose.disconnect();
}

seed().catch(async (err) => {
  console.error("Seed failed:", err.message);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
