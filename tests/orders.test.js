import { describe, it, expect, beforeEach, vi } from "vitest";
import request from "supertest";

vi.mock("../src/config/firebase.js", () => ({
  firebaseAuth: {
    verifyIdToken: vi.fn(),
  },
}));

vi.mock("../src/db/pool.js", () => ({
  pool: {
    query: vi.fn(),
  },
}));

import { firebaseAuth } from "../src/config/firebase.js";
import { pool } from "../src/db/pool.js";
import app from "../src/app.js";

const token = "test-token";
const firebaseUid = "test-firebase-uid";

const userId = "2184773b-ba3f-46c2-9fbc-224984f2a95f";
const orderId = "3184773b-ba3f-46c2-9fbc-224984f2a95f";

describe("Orders API", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: firebaseUid,
      email: "buyer@example.com",
    });
  });

  it("should reject requests without authentication", async () => {
    const response = await request(app).get("/api/orders");

    expect(response.status).toBe(401);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("should retrieve the authenticated buyer's orders", async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [{ id: userId }],
      })
      .mockResolvedValueOnce({
        rows: [
          {
            id: orderId,
            status: "pending",
            total_cents: 2500,
            items: [],
          },
        ],
      });

    const response = await request(app)
      .get("/api/orders")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.count).toBe(1);
    expect(response.body.orders[0].id).toBe(orderId);

    expect(pool.query).toHaveBeenCalledTimes(2);
  });

  it("should reject an invalid order UUID", async () => {
    const response = await request(app)
      .get("/api/orders/not-a-valid-uuid")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(pool.query).not.toHaveBeenCalled();
  });

  it("should not expose another buyer's order", async () => {
    pool.query
      .mockResolvedValueOnce({
        rows: [{ id: userId }],
      })
      .mockResolvedValueOnce({
        rows: [],
      });

    const response = await request(app)
      .get(`/api/orders/${orderId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
    expect(response.body.message).toBe("Order not found");
  });

  it("should reject users without an active seller profile", async () => {
    pool.query.mockResolvedValueOnce({
      rows: [],
    });

    const response = await request(app)
      .get("/api/orders/seller")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(403);
    expect(response.body.message).toBe("An active seller profile is required");
  });
});
