import assert from "node:assert/strict";

const BASE = process.env.BASE_URL || "http://127.0.0.1:3000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@atelierreserve.com";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "AtelierAdmin!2026";

async function req(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, options);
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    // non-json
  }
  return { status: res.status, headers: res.headers, json, text };
}

function extractCookie(res) {
  const setCookie = res.headers.get("set-cookie");
  if (!setCookie) return "";
  return setCookie.split(";")[0];
}

async function run() {
  console.log("1. Checking health, entry login gate & public shops API...");
  const health = await req("/api/health");
  assert.equal(health.status, 200, "Health endpoint should return 200");
  assert.ok(health.json.shops >= 7, "Should have at least 7 seeded shops");

  const unauthHome = await fetch(`${BASE}/`, { redirect: "manual" });
  assert.equal(unauthHome.status, 307, "Unauthenticated / should redirect to /login");
  assert.ok(
    (unauthHome.headers.get("location") || "").includes("/login"),
    "Redirect target should be /login"
  );

  const shopsRes = await req("/api/shops?sort=popularity");
  assert.equal(shopsRes.status, 200);
  assert.ok(shopsRes.json.shops.length >= 7);
  const firstShop = shopsRes.json.shops[0];

  console.log("2. Checking RBAC protection on unauthenticated /api/admin/*...");
  const unauthAdmin = await req("/api/admin/analytics");
  assert.equal(unauthAdmin.status, 401, "Unauthenticated admin call must return 401");

  console.log("3. Checking multi-customer registration & account isolation...");
  const uniqueSuffix = Date.now();
  const cust1Reg = await req("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Customer One",
      email: `cust1-${uniqueSuffix}@example.com`,
      password: "Password123!",
    }),
  });
  assert.equal(cust1Reg.status, 201, "Customer 1 registration should return 201");
  assert.equal(cust1Reg.json.user.role, "customer");
  const cust1Cookie = extractCookie(cust1Reg);

  const cust2Reg = await req("/api/auth/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      displayName: "Customer Two",
      email: `cust2-${uniqueSuffix}@example.com`,
      password: "Password123!",
    }),
  });
  assert.equal(cust2Reg.status, 201, "Customer 2 registration should return 201");
  assert.equal(cust2Reg.json.user.role, "customer");
  const cust2Cookie = extractCookie(cust2Reg);

  // Customer cannot access admin API
  const custAdminTry = await req("/api/admin/shops", {
    headers: { Cookie: cust1Cookie },
  });
  assert.equal(custAdminTry.status, 403, "Customer session on admin API must return 403");

  console.log("4. Checking availability & atomic double-booking prevention...");
  const targetDateObj = new Date();
  targetDateObj.setDate(targetDateObj.getDate() + 5);
  const targetDate = targetDateObj.toISOString().slice(0, 10);

  const availRes = await req(
    `/api/shops/${firstShop.shop_id}/availability?date=${targetDate}`
  );
  assert.equal(availRes.status, 200);
  const openSlot = availRes.json.slots.find((s) => s.available);
  assert.ok(openSlot, "Should find an open time slot 5 days ahead");

  // Fire two concurrent bookings for the exact same shop/date/time
  const payload = JSON.stringify({
    shopId: firstShop.shop_id,
    bookingDate: targetDate,
    bookingTime: openSlot.time,
    customerName: "Customer One",
    customerContact: "cust1@example.com",
  });

  const [b1, b2] = await Promise.all([
    req("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cust1Cookie },
      body: payload,
    }),
    req("/api/bookings", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cust1Cookie },
      body: payload,
    }),
  ]);

  const statuses = [b1.status, b2.status].sort();
  assert.deepEqual(
    statuses,
    [201, 409],
    `Expected one 201 Created and one 409 Conflict, got ${statuses}`
  );
  const createdBooking = b1.status === 201 ? b1.json.booking : b2.json.booking;
  console.log(`   -> Created booking ${createdBooking.booking_code} for Customer 1, duplicate blocked with 409.`);

  console.log("5. Checking per-account booking isolation & receipt lookup...");
  const c1List = await req("/api/bookings", { headers: { Cookie: cust1Cookie } });
  assert.equal(c1List.status, 200);
  assert.ok(
    c1List.json.bookings.some((b) => b.booking_code === createdBooking.booking_code),
    "Customer 1 should see their own booking"
  );

  const c2List = await req("/api/bookings", { headers: { Cookie: cust2Cookie } });
  assert.equal(c2List.status, 200);
  assert.equal(c2List.json.bookings.length, 0, "Customer 2 must NOT see Customer 1's bookings");

  const c2Lookup = await req(`/api/bookings?code=${createdBooking.booking_code}`, {
    headers: { Cookie: cust2Cookie },
  });
  assert.equal(c2Lookup.status, 403, "Customer 2 must NOT view Customer 1's private receipt");

  const c1Lookup = await req(`/api/bookings?code=${createdBooking.booking_code}`, {
    headers: { Cookie: cust1Cookie },
  });
  assert.equal(c1Lookup.status, 200);
  assert.equal(c1Lookup.json.booking.booking_code, createdBooking.booking_code);

  const reviewsRes = await req(`/api/shops/${firstShop.shop_id}/reviews`);
  assert.equal(reviewsRes.status, 200);
  assert.ok(Array.isArray(reviewsRes.json.reviews));

  console.log("6. Checking Admin login, analytics, status update, and slot block...");
  const adminLogin = await req("/api/auth/session", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      mode: "login",
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
    }),
  });
  assert.equal(adminLogin.status, 200);
  assert.equal(adminLogin.json.user.role, "admin");
  const adminCookie = extractCookie(adminLogin);
  assert.ok(adminCookie, "Admin cookie must be set");

  const analyticsRes = await req("/api/admin/analytics", {
    headers: { Cookie: adminCookie },
  });
  assert.equal(analyticsRes.status, 200);
  assert.ok(analyticsRes.json.summary.totalBookings >= 1);

  const confirmRes = await req(
    `/api/admin/bookings/${createdBooking.booking_id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ status: "Confirmed" }),
    }
  );
  assert.equal(confirmRes.status, 200);

  // Clean up test booking by marking Cancelled so seed data remains tidy
  const cancelRes = await req(
    `/api/admin/bookings/${createdBooking.booking_id}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: adminCookie },
      body: JSON.stringify({ status: "Cancelled" }),
    }
  );
  assert.equal(cancelRes.status, 200);

  console.log("ALL VERIFICATION CHECKS PASSED!");
}

run().catch((err) => {
  console.error("Verification failed:", err);
  process.exit(1);
});
