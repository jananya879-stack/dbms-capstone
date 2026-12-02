const mongoose = require("mongoose");
const { BLOOD_GROUPS, MIN_DONATION_GAP_DAYS, addDays } = require("../lib/blood");

const { Schema } = mongoose;
const ref = (model, extra = {}) => ({ type: Schema.Types.ObjectId, ref: model, ...extra });

const PHONE_RE = /^\+?[0-9]{7,15}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const phone = {
  type: String,
  required: [true, "Phone number is required"],
  trim: true,
  set: (v) => (typeof v === "string" ? v.replace(/[\s-]/g, "") : v), // store digits only
  match: [PHONE_RE, "Enter a valid phone number (7-15 digits)"],
};
const email = {
  type: String, trim: true, lowercase: true,
  match: [EMAIL_RE, "Enter a valid email address"],
};
const bloodGroup = {
  type: String,
  enum: { values: BLOOD_GROUPS, message: "Invalid blood group" },
  required: [true, "Blood group is required"],
};
const integer = (label, min, max) => ({
  type: Number,
  min: [min, `${label} must be at least ${min}`],
  ...(max ? { max: [max, `${label} cannot be more than ${max}`] } : {}),
  validate: { validator: Number.isInteger, message: `${label} must be a whole number` },
});

const jsonOptions = { virtuals: true, versionKey: false, transform: (doc, ret) => { delete ret.id; return ret; } };

/* ---------- Donor ---------- */
const donorSchema = new Schema({
  donorName: { type: String, required: [true, "Donor name is required"], trim: true, minlength: [2, "Name is too short"], maxlength: 80 },
  age: { ...integer("Age", 18, 65), required: [true, "Age is required"] },
  gender: { type: String, enum: { values: ["Male", "Female", "Other"], message: "Invalid gender" } },
  bloodGroup: { ...bloodGroup },
  phone: { ...phone },
  email: { ...email },
  address: { type: String, trim: true, maxlength: 200 },
  lastDonationDate: Date,
  createdAt: { type: Date, default: Date.now },
});
donorSchema.index({ phone: 1 }, { unique: true });
donorSchema.virtual("nextEligibleDate").get(function () {
  return this.lastDonationDate ? addDays(this.lastDonationDate, MIN_DONATION_GAP_DAYS) : null;
});
donorSchema.set("toJSON", jsonOptions);

/* ---------- Donation (history of each donation event) ---------- */
const donationSchema = new Schema({
  donor: ref("Donor", { required: true }),
  bloodGroup: { ...bloodGroup },
  quantity: { ...integer("Units", 1, 2), default: 1 },
  donationDate: { type: Date, default: Date.now },
  notes: { type: String, trim: true, maxlength: 300 },
});
donationSchema.index({ donationDate: -1 });
donationSchema.set("toJSON", jsonOptions);

/* ---------- Inventory (one row = a batch of units sharing group + expiry) ---------- */
const inventorySchema = new Schema({
  donation: ref("Donation"),
  donor: ref("Donor"),
  source: { type: String, trim: true, default: "Donation" },
  bloodGroup: { ...bloodGroup },
  quantity: { ...integer("Units", 1), default: 1 },
  collectionDate: { type: Date, default: Date.now },
  expiryDate: { type: Date, required: true },
  status: { type: String, enum: ["Available", "Reserved", "Distributed", "Expired", "Discarded"], default: "Available" },
});
inventorySchema.index({ status: 1, expiryDate: 1 });
inventorySchema.index({ bloodGroup: 1, status: 1 });
inventorySchema.set("toJSON", jsonOptions);

/* ---------- Hospital ---------- */
const hospitalSchema = new Schema({
  hospitalName: { type: String, required: [true, "Hospital name is required"], trim: true, minlength: [2, "Name is too short"], maxlength: 120 },
  contactPerson: { type: String, trim: true, maxlength: 80 },
  phone: { ...phone },
  email: { ...email },
  address: { type: String, trim: true, maxlength: 200 },
  createdAt: { type: Date, default: Date.now },
});
hospitalSchema.set("toJSON", jsonOptions);

/* ---------- Blood request ---------- */
const requestSchema = new Schema({
  hospital: ref("Hospital", { required: [true, "Hospital is required"] }),
  patientCode: { type: String, trim: true, maxlength: 40 },
  bloodGroup: { ...bloodGroup },
  quantity: { ...integer("Units", 1, 20), required: [true, "Units required is required"] },
  urgency: { type: String, enum: ["Normal", "Urgent", "Critical"], default: "Normal" },
  requestDate: { type: Date, default: Date.now },
  requestStatus: { type: String, enum: ["Pending", "Approved", "Fulfilled", "Rejected"], default: "Pending" },
  notes: { type: String, trim: true, maxlength: 300 },
  locked: { type: Boolean, default: false },   // true while stock is being allocated
  fulfilledAt: Date,
});
requestSchema.index({ requestStatus: 1, requestDate: -1 });
requestSchema.set("toJSON", { ...jsonOptions, transform: (doc, ret) => { delete ret.id; delete ret.locked; return ret; } });

/* ---------- Distribution ---------- */
const distributionSchema = new Schema({
  request: ref("BloodRequest", { required: true }),
  hospital: ref("Hospital", { required: true }),
  inventoryUnits: [ref("BloodInventory")],
  bloodGroup: String,
  quantity: { type: Number, required: true },
  breakdown: [{ _id: false, bloodGroup: String, quantity: Number }],
  distributedAt: { type: Date, default: Date.now },
  issuedBy: String,
});
distributionSchema.set("toJSON", jsonOptions);

module.exports = {
  Donor: mongoose.model("Donor", donorSchema),
  Donation: mongoose.model("Donation", donationSchema),
  BloodInventory: mongoose.model("BloodInventory", inventorySchema),
  Hospital: mongoose.model("Hospital", hospitalSchema),
  BloodRequest: mongoose.model("BloodRequest", requestSchema),
  Distribution: mongoose.model("Distribution", distributionSchema),
};
