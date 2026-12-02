// Pure blood-bank rules. No database access here, so it is easy to test.

const BLOOD_GROUPS = ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"];

// recipient group -> donor groups whose red cells they can receive
const COMPATIBLE_DONORS = {
  "O-": ["O-"],
  "O+": ["O-", "O+"],
  "A-": ["O-", "A-"],
  "A+": ["O-", "O+", "A-", "A+"],
  "B-": ["O-", "B-"],
  "B+": ["O-", "O+", "B-", "B+"],
  "AB-": ["O-", "A-", "B-", "AB-"],
  "AB+": ["O-", "O+", "A-", "A+", "B-", "B+", "AB-", "AB+"],
};

const SHELF_LIFE_DAYS = 42;          // red cell shelf life
const MIN_DONATION_GAP_DAYS = 56;    // minimum gap between whole-blood donations
const EXPIRING_SOON_DAYS = 7;
const LOW_STOCK_UNITS = 5;           // below this a group is flagged "Low"
const CRITICAL_STOCK_UNITS = 2;      // at or below this a group is "Critical"
const DAY_MS = 86400000;

const addDays = (date, days) => new Date(new Date(date).getTime() + days * DAY_MS);

/**
 * Decide which inventory units to use for a request.
 * Same blood group first, then other compatible groups; inside each tier the
 * units closest to expiry go first (FEFO) so stock is not wasted.
 */
function planAllocation(units, recipientGroup, quantity) {
  const donors = COMPATIBLE_DONORS[recipientGroup];
  if (!donors) throw new Error(`Unknown blood group: ${recipientGroup}`);

  const eligible = units
    .filter((u) => donors.includes(u.bloodGroup) && u.quantity > 0)
    .sort((a, b) => {
      const tierA = a.bloodGroup === recipientGroup ? 0 : 1;
      const tierB = b.bloodGroup === recipientGroup ? 0 : 1;
      if (tierA !== tierB) return tierA - tierB;
      return new Date(a.expiryDate) - new Date(b.expiryDate);
    });

  const available = eligible.reduce((sum, u) => sum + u.quantity, 0);
  const picks = [];
  const byGroup = {};
  let remaining = quantity;

  for (const unit of eligible) {
    if (remaining <= 0) break;
    const take = Math.min(unit.quantity, remaining);
    picks.push({ unitId: unit._id, bloodGroup: unit.bloodGroup, take, whole: take === unit.quantity });
    byGroup[unit.bloodGroup] = (byGroup[unit.bloodGroup] || 0) + take;
    remaining -= take;
  }

  return {
    picks,
    available,
    shortfall: Math.max(0, quantity - available),
    breakdown: Object.entries(byGroup).map(([bloodGroup, qty]) => ({ bloodGroup, quantity: qty })),
  };
}

function stockLevel(units) {
  if (units <= CRITICAL_STOCK_UNITS) return "critical";
  if (units < LOW_STOCK_UNITS) return "low";
  return "healthy";
}

module.exports = {
  BLOOD_GROUPS, COMPATIBLE_DONORS, SHELF_LIFE_DAYS, MIN_DONATION_GAP_DAYS,
  EXPIRING_SOON_DAYS, LOW_STOCK_UNITS, CRITICAL_STOCK_UNITS, DAY_MS,
  addDays, planAllocation, stockLevel,
};
