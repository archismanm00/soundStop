import {
  describe,
  it,
  expect,
  beforeAll,
  beforeEach,
  afterAll,
  vi,
} from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";

vi.mock("../src/config/firebase.js", () => ({
  firebaseAuth: {
    verifyIdToken: vi.fn(),
  },
}));

import { firebaseAuth } from "../src/config/firebase.js";
import app from "../src/app.js";
import { pool } from "../src/db/pool.js";

const firebaseUid = `address-test-${randomUUID()}`;
const email = `address-test-${randomUUID()}@example.com`;
const token = "test-address-token";

const otherFirebaseUid = `address-other-${randomUUID()}`;
const otherEmail = `address-other-${randomUUID()}@example.com`;
const otherToken = "other-address-token";

const validAddress = {
  recipient_name: "Test Recipient",
  phone_number: "1234567890",
  address_line1: "123 Test Street",
  address_line2: "Apartment 4",
  city: "New Brunswick",
  state_region: "New Jersey",
  postal_code: "08901",
  country_code: "us",
};

async function createAddress(data = validAddress) {
  return request(app)
    .post("/api/addresses")
    .set("Authorization", `Bearer ${token}`)
    .send(data);
}

describe("Address API", () => {
  beforeAll(async () => {
    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: firebaseUid,
      email,
      name: "Address Test User",
    });

    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
  });

  beforeEach(async () => {
    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: firebaseUid,
      email,
      name: "Address Test User",
    });

    await pool.query(
      `DELETE FROM addresses
       WHERE user_id = (
         SELECT id FROM users WHERE firebase_uid = $1
       )`,
      [firebaseUid],
    );
  });

  afterAll(async () => {
    await pool.query("DELETE FROM users WHERE firebase_uid = $1", [
      otherFirebaseUid,
    ]);

    await pool.query("DELETE FROM users WHERE firebase_uid = $1", [
      firebaseUid,
    ]);

    await pool.end();
  });

  it("should create the first address as the default address", async () => {
    const response = await createAddress({
      ...validAddress,
      is_default: false,
    });

    expect(response.status).toBe(201);
    expect(response.body.success).toBe(true);
    expect(response.body.address.is_default).toBe(true);
    expect(response.body.address.country_code).toBe("US");
  });

  it("should create subsequent addresses as non-default", async () => {
    await createAddress();

    const response = await createAddress({
      ...validAddress,
      address_line1: "456 Second Street",
    });

    expect(response.status).toBe(201);
    expect(response.body.address.is_default).toBe(false);
  });

  it("should replace the previous default when creating an explicitly default address", async () => {
    const first = await createAddress();

    const second = await createAddress({
      ...validAddress,
      address_line1: "456 Second Street",
      is_default: true,
    });

    expect(first.body.address.is_default).toBe(true);
    expect(second.status).toBe(201);
    expect(second.body.address.is_default).toBe(true);

    const response = await request(app)
      .get("/api/addresses")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);

    const defaults = response.body.addresses.filter(
      (address) => address.is_default,
    );

    expect(defaults).toHaveLength(1);
    expect(defaults[0].id).toBe(second.body.address.id);
  });

  it("should retrieve all addresses belonging to the user", async () => {
    await createAddress();

    await createAddress({
      ...validAddress,
      address_line1: "456 Second Street",
    });

    const response = await request(app)
      .get("/api/addresses")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.addresses).toHaveLength(2);
  });

  it("should retrieve a specific address", async () => {
    const created = await createAddress();

    const response = await request(app)
      .get(`/api/addresses/${created.body.address.id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.address.id).toBe(created.body.address.id);
  });

  it("should update an address", async () => {
    const created = await createAddress();

    const response = await request(app)
      .patch(`/api/addresses/${created.body.address.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        city: "Piscataway",
        postal_code: "08854",
      });

    expect(response.status).toBe(200);
    expect(response.body.address.city).toBe("Piscataway");
    expect(response.body.address.postal_code).toBe("08854");
  });

  it("should reject attempts to unset the current default address", async () => {
    const created = await createAddress();

    const response = await request(app)
      .patch(`/api/addresses/${created.body.address.id}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        is_default: false,
      });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("should allow setting another address as the default", async () => {
    await createAddress();

    const second = await createAddress({
      ...validAddress,
      address_line1: "456 Second Street",
    });

    const response = await request(app)
      .patch(`/api/addresses/${second.body.address.id}/default`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.address.is_default).toBe(true);

    const list = await request(app)
      .get("/api/addresses")
      .set("Authorization", `Bearer ${token}`);

    expect(
      list.body.addresses.filter((address) => address.is_default),
    ).toHaveLength(1);
  });

  it("should promote the newest remaining address when deleting the default", async () => {
    const first = await createAddress();

    const second = await createAddress({
      ...validAddress,
      address_line1: "456 Second Street",
    });

    const response = await request(app)
      .delete(`/api/addresses/${first.body.address.id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);

    const list = await request(app)
      .get("/api/addresses")
      .set("Authorization", `Bearer ${token}`);

    expect(list.status).toBe(200);
    expect(list.body.addresses).toHaveLength(1);
    expect(list.body.addresses[0].id).toBe(second.body.address.id);
    expect(list.body.addresses[0].is_default).toBe(true);
  });

  it("should allow deleting the only address", async () => {
    const created = await createAddress();

    const response = await request(app)
      .delete(`/api/addresses/${created.body.address.id}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);

    const list = await request(app)
      .get("/api/addresses")
      .set("Authorization", `Bearer ${token}`);

    expect(list.body.addresses).toHaveLength(0);
  });

  it("should reject invalid address IDs", async () => {
    const response = await request(app)
      .get("/api/addresses/not-a-valid-uuid")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(400);
  });

  /*
  it("should reject an invalid request body", async () => {
    const response = await request(app)
      .post("/api/addresses")
      .set("Authorization", `Bearer ${token}`)
      .set("Content-Type", "application/json")
      .send("null");

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });
  */

  it("should reject an array as an address request body", async () => {
    const response = await request(app)
      .post("/api/addresses")
      .set("Authorization", `Bearer ${token}`)
      .send([]);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.message).toBe("Request body must be a JSON object");
  });
  it("should prevent users from accessing another user's address", async () => {
    const created = await createAddress();

    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: otherFirebaseUid,
      email: otherEmail,
      name: "Other Test User",
    });

    const profileResponse = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${otherToken}`);

    expect(profileResponse.status).toBe(200);

    const response = await request(app)
      .get(`/api/addresses/${created.body.address.id}`)
      .set("Authorization", `Bearer ${otherToken}`);

    expect(response.status).toBe(404);
  });

  it("should reject requests without authentication", async () => {
    const response = await request(app).get("/api/addresses");

    expect(response.status).toBe(401);
  });
});
