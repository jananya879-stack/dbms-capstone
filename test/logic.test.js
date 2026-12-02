const test = require("node:test");
const assert = require("node:assert/strict");
const { planAllocation, stockLevel, COMPATIBLE_DONORS, BLOOD_GROUPS } = require("../lib/blood");
const { createAuth } = require("../lib/auth");
const { pick } = require("../lib/http");

const unit = (id, bloodGroup, quantity, days) => ({ _id: id, bloodGroup, quantity, expiryDate: new Date(Date.now() + days * 86400000) });

test("compatibility matrix is symmetric with the ABO/Rh rules", () => {
  assert.deepEqual(COMPATIBLE_DONORS["O-"], ["O-"]);
  assert.equal(COMPATIBLE_DONORS["AB+"].length, 8);
  // O- can donate to everyone, AB+ can only be given to AB+
  for (const g of BLOOD_GROUPS) assert.ok(COMPATIBLE_DONORS[g].includes("O-"));
  for (const g of BLOOD_GROUPS.filter((g) => g !== "AB+")) assert.ok(!COMPATIBLE_DONORS[g].includes("AB+"));
});

test("allocation prefers the exact group, then earliest expiry", () => {
  const units = [unit("a", "O-", 5, 2), unit("b", "A+", 2, 30), unit("c", "A+", 3, 10), unit("d", "O+", 4, 1)];
  const plan = planAllocation(units, "A+", 4);
  assert.deepEqual(plan.picks.map((p) => [p.unitId, p.take]), [["c", 3], ["b", 1]]);
  assert.equal(plan.picks[0].whole, true);
  assert.equal(plan.picks[1].whole, false);
  assert.equal(plan.shortfall, 0);
});

test("allocation falls back to compatible groups and reports a breakdown", () => {
  const units = [unit("a", "A+", 1, 5), unit("b", "O+", 2, 3), unit("c", "B+", 9, 1)];
  const plan = planAllocation(units, "A+", 3);
  assert.deepEqual(plan.breakdown, [{ bloodGroup: "A+", quantity: 1 }, { bloodGroup: "O+", quantity: 2 }]);
  assert.ok(!plan.picks.some((p) => p.bloodGroup === "B+")); // B+ is not compatible with A+
});

test("allocation reports shortfall instead of over-allocating", () => {
  const plan = planAllocation([unit("a", "O-", 2, 5)], "O-", 5);
  assert.equal(plan.available, 2);
  assert.equal(plan.shortfall, 3);
});

test("stock levels", () => {
  assert.equal(stockLevel(0), "critical");
  assert.equal(stockLevel(2), "critical");
  assert.equal(stockLevel(3), "low");
  assert.equal(stockLevel(5), "healthy");
});

test("auth: credentials and tokens", () => {
  const auth = createAuth({ username: "admin", password: "pw", secret: "s3cret", ttlHours: 1 });
  assert.equal(auth.verifyCredentials("admin", "pw"), true);
  assert.equal(auth.verifyCredentials("admin", "nope"), false);
  assert.equal(auth.verifyCredentials("root", "pw"), false);
  assert.equal(auth.verifyCredentials(undefined, undefined), false);

  const token = auth.issueToken({ username: "admin", role: "admin" });
  assert.deepEqual(auth.verifyToken(token), { username: "admin", role: "admin" });
  assert.equal(auth.verifyToken(token + "x"), null);                       // tampered signature
  assert.equal(auth.verifyToken("garbage"), null);
  assert.equal(auth.verifyToken(token, Date.now() + 2 * 3600 * 1000), null); // expired
  const other = createAuth({ username: "admin", password: "pw", secret: "different" });
  assert.equal(other.verifyToken(token), null);                              // wrong secret
});

test("pick whitelists, trims and clears empty strings", () => {
  const out = pick({ a: "  x ", b: "", c: 3, isAdmin: true }, ["a", "b", "c", "d"]);
  assert.deepEqual(out, { a: "x", b: undefined, c: 3 });
  assert.ok(!("isAdmin" in out) && !("d" in out));
});
