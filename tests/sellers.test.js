import { describe, it, expect, afterAll, beforeEach, vi } from "vitest";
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

const firebaseUid = `seller-test-${randomUUID()}`;
const email = `seller-${randomUUID()}@example.com`;
const token = "test-token";

let sellerId;
let userId;

beforeEach(() => {
  firebaseAuth.verifyIdToken.mockResolvedValue({
    uid: firebaseUid,
    email,
    name: "Seller Test",
  });
});

describe("Seller API", () => {
  it("should create a user and seller profile", async () => {
    const userResponse = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(userResponse.status).toBe(200);

    userId = userResponse.body.user.id;

    const sellerResponse = await request(app)
      .post("/api/sellers")
      .set("Authorization", `Bearer ${token}`)
      .send({
        store_name: "Test Records",
        store_description: "A record store for testing",
      });

    expect(sellerResponse.status).toBe(201);
    expect(sellerResponse.body.seller.store_name).toBe("Test Records");

    sellerId = sellerResponse.body.seller.id;
  });

  /*it("should retrieve a seller profile", async () => {
    const response = await request(app).get(`/api/sellers/${sellerId}`);

    expect(response.status).toBe(200);
    expect(response.body.seller.user_id).toBe(userId);
  });*/

  it("should retrieve a public seller profile without private fields", async () => {
    const response = await request(app).get(`/api/sellers/${sellerId}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    // Public store information
    expect(response.body.seller.id).toBe(sellerId);
    expect(response.body.seller.store_name).toBe("Test Records");
    expect(response.body.seller.store_description).toBe(
      "A record store for testing",
    );

    // Internal and private fields must not be exposed
    expect(response.body.seller).not.toHaveProperty("user_id");
    expect(response.body.seller).not.toHaveProperty("is_active");
    expect(response.body.seller).not.toHaveProperty("email");
    expect(response.body.seller).not.toHaveProperty("firebase_uid");
  });

  it("should reject an invalid seller request", async () => {
    const response = await request(app)
      .post("/api/sellers")
      .set("Authorization", `Bearer ${token}`)
      .send({ store_name: "" });

    expect(response.status).toBe(400);
  });
});

afterAll(async () => {
  if (userId) {
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  }

  await pool.end();
});
