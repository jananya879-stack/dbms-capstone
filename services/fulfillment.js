const { BloodRequest, BloodInventory, Distribution } = require("../models");
const { COMPATIBLE_DONORS, planAllocation } = require("../lib/blood");
const { httpError } = require("../lib/http");
const { expireStale } = require("./inventory");

/**
 * Allocate stock to a request and record the distribution.
 *
 * Safety measures (MongoDB standalone servers have no transactions, so these
 * are done with atomic conditional updates):
 *  1. The request is "locked" atomically, so a double click or two admins can
 *     not fulfil the same request twice.
 *  2. Every unit is claimed with a conditional update. If stock changed since
 *     it was read, everything already claimed is rolled back.
 */
async function fulfillRequest(requestId, issuedBy = "admin") {
  const request = await BloodRequest.findOneAndUpdate(
    { _id: requestId, requestStatus: { $in: ["Pending", "Approved"] }, locked: { $ne: true } },
    { $set: { locked: true } },
    { new: true }
  );

  if (!request) {
    const existing = await BloodRequest.findById(requestId);
    if (!existing) throw httpError(404, "Request not found");
    if (existing.locked) throw httpError(409, "This request is already being processed. Try again in a moment.");
    throw httpError(400, `This request is already ${existing.requestStatus.toLowerCase()}.`);
  }

  const claimed = [];
  try {
    await expireStale();
    const units = await BloodInventory.find({
      bloodGroup: { $in: COMPATIBLE_DONORS[request.bloodGroup] },
      status: "Available",
      expiryDate: { $gt: new Date() },
    }).lean();

    const plan = planAllocation(units, request.bloodGroup, request.quantity);
    if (plan.shortfall > 0) {
      throw httpError(400, `Not enough compatible stock: ${request.quantity} unit(s) needed, ${plan.available} available.`);
    }

    const issuedUnitIds = [];
    for (const pick of plan.picks) {
      if (pick.whole) {
        const done = await BloodInventory.findOneAndUpdate(
          { _id: pick.unitId, status: "Available", quantity: pick.take },
          { $set: { status: "Distributed" } }
        );
        if (!done) throw httpError(409, "Stock changed while allocating. Please try again.");
        claimed.push({ whole: true, id: pick.unitId });
        issuedUnitIds.push(pick.unitId);
      } else {
        // Take part of a batch: reduce it and record the issued part as its own row.
        const source = await BloodInventory.findOneAndUpdate(
          { _id: pick.unitId, status: "Available", quantity: { $gt: pick.take } },
          { $inc: { quantity: -pick.take } },
          { new: false }
        ).lean();
        if (!source) throw httpError(409, "Stock changed while allocating. Please try again.");
        const issued = await BloodInventory.create({
          donation: source.donation, donor: source.donor, source: source.source,
          bloodGroup: source.bloodGroup, quantity: pick.take,
          collectionDate: source.collectionDate, expiryDate: source.expiryDate, status: "Distributed",
        });
        claimed.push({ whole: false, id: pick.unitId, take: pick.take, issuedId: issued._id });
        issuedUnitIds.push(issued._id);
      }
    }

    const distribution = await Distribution.create({
      request: request._id, hospital: request.hospital, inventoryUnits: issuedUnitIds,
      bloodGroup: request.bloodGroup, quantity: request.quantity,
      breakdown: plan.breakdown, issuedBy,
    });

    request.requestStatus = "Fulfilled";
    request.fulfilledAt = new Date();
    request.locked = false;
    await request.save();
    return distribution;
  } catch (err) {
    await rollback(claimed);
    await BloodRequest.updateOne({ _id: request._id }, { $set: { locked: false } });
    throw err;
  }
}

async function rollback(claimed) {
  for (const c of claimed.reverse()) {
    try {
      if (c.whole) {
        await BloodInventory.updateOne({ _id: c.id }, { $set: { status: "Available" } });
      } else {
        await BloodInventory.updateOne({ _id: c.id }, { $inc: { quantity: c.take } });
        await BloodInventory.deleteOne({ _id: c.issuedId });
      }
    } catch (e) {
      console.error("Rollback failed for inventory unit", c.id, e);
    }
  }
}

module.exports = { fulfillRequest };
