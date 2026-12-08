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

const firebaseUid = `product-test-${randomUUID()}`;
const email = `product-${randomUUID()}@example.com`;
const token = "test-token";

let userId;
let sellerId;
let productId;

beforeEach(() => {
  firebaseAuth.verifyIdToken.mockResolvedValue({
    uid: firebaseUid,
    email,
    name: "Product Test User",
  });
});

describe("Product API", () => {
  it("should reject unauthenticated product creation", async () => {
    const response = await request(app).post("/api/products").send({
      title: "Unauthorized Record",
      price_cents: 1999,
      condition: "new",
    });

    expect(response.status).toBe(401);
  });

  it("should create a user, seller, and product", async () => {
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
        store_name: "Vinyl Heaven",
      });

    expect(sellerResponse.status).toBe(201);
    sellerId = sellerResponse.body.seller.id;

    const productResponse = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        seller_id: sellerId,
        title: "Abbey Road",
        description: "The Beatles vinyl record",
        price_cents: 2999,
        condition: "very_good",
        inventory_quantity: 5,
        brand: "Apple Records",
        release_year: 1969,
      });

    expect(productResponse.status).toBe(201);

    productId = productResponse.body.product.id;

    expect(productResponse.body.product.title).toBe("Abbey Road");
    expect(productResponse.body.product.price_cents).toBe("2999");
  });

  it("should allow the product owner to assign categories", async () => {
    const response = await request(app)
      .post(`/api/products/${productId}/categories`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        category_ids: ["8b455a23-c78a-40d8-b07c-800e96023677"],
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.added_count).toBe(1);
  });

  it("should reject unauthenticated category assignment", async () => {
    const response = await request(app)
      .post(`/api/products/${productId}/categories`)
      .send({
        category_ids: ["8b455a23-c78a-40d8-b07c-800e96023677"],
      });

    expect(response.status).toBe(401);
  });

  it("should prevent another user from assigning product categories", async () => {
    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: `different-user-${randomUUID()}`,
      email: `different-${randomUUID()}@example.com`,
      name: "Different User",
    });

    const response = await request(app)
      .post(`/api/products/${productId}/categories`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        category_ids: ["8b455a23-c78a-40d8-b07c-800e96023677"],
      });

    expect(response.status).toBe(403);
  });
  it("should retrieve a product by ID", async () => {
    const response = await request(app).get(`/api/products/${productId}`);

    expect(response.status).toBe(200);
    expect(response.body.product.title).toBe("Abbey Road");
    expect(response.body.product.store_name).toBe("Vinyl Heaven");
  });

  it("should display products in the marketplace", async () => {
    const response = await request(app).get("/api/products");

    expect(response.status).toBe(200);
    expect(response.body.count).toBeGreaterThanOrEqual(1);
    expect(response.body.products.some((p) => p.id === productId)).toBe(true);
  });

  it("should search the database before pagination", async () => {
    const response = await request(app).get("/api/products").query({
      q: "Beatles",
      condition: "very_good",
      min_price_cents: "2999",
      max_price_cents: "2999",
      limit: "1",
    });

    expect(response.status).toBe(200);
    expect(
      response.body.products.some((product) => product.id === productId),
    ).toBe(true);
  });

  it("should exclude products outside the requested price range", async () => {
    const response = await request(app).get("/api/products").query({
      q: "Abbey Road",
      max_price_cents: "100",
    });

    expect(response.status).toBe(200);
    expect(
      response.body.products.some((product) => product.id === productId),
    ).toBe(false);
  });

  it.each([
    { condition: "damaged" },
    { min_price_cents: "3000", max_price_cents: "1000" },
    { min_price_cents: "-1" },
    { limit: "20oops" },
    { category_id: "invalid" },
    { q: ["one", "two"] },
  ])("should reject invalid catalog parameters %j", async (query) => {
    const response = await request(app).get("/api/products").query(query);
    expect(response.status).toBe(400);
  });

  it("should reject invalid product information", async () => {
    const response = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "",
        price_cents: -100,
        condition: "damaged",
      });

    expect(response.status).toBe(400);
  });
});

afterAll(async () => {
  if (userId) {
    await pool.query(
      `DELETE FROM products
       WHERE seller_id IN (
         SELECT id FROM seller_profiles WHERE user_id = $1
       )`,
      [userId],
    );

    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  }

  await pool.end();
});
