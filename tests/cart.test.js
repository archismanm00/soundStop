import {
  describe,
  it,
  expect,
  afterAll,
  beforeAll,
  beforeEach,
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

const firebaseUid = `cart-test-${randomUUID()}`;
const email = `cart-${randomUUID()}@example.com`;
const token = "cart-test-token";

let userId;
let productId;
let cartId;

beforeEach(() => {
  firebaseAuth.verifyIdToken.mockResolvedValue({
    uid: firebaseUid,
    email,
    name: "Cart Test User",
  });
});

describe("Cart API", () => {
  beforeAll(async () => {
    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: firebaseUid,
      email,
      name: "Cart Test User",
    });

    // Create a test user.
    const userResponse = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(userResponse.status).toBe(200);
    userId = userResponse.body.user.id;

    // Create a seller profile.
    const sellerResponse = await request(app)
      .post("/api/sellers")
      .set("Authorization", `Bearer ${token}`)
      .send({
        store_name: "Cart Test Records",
        store_description: "Store used for cart tests",
      });

    expect(sellerResponse.status).toBe(201);

    // Create a product.
    const productResponse = await request(app)
      .post("/api/products")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Cart Test Vinyl",
        description: "A test vinyl record",
        price_cents: 2500,
        condition: "very_good",
        inventory_quantity: 5,
        brand: "Test Records",
        release_year: 2020,
      });

    expect(productResponse.status).toBe(201);
    productId = productResponse.body.product.id;
  });

  it("should reject requests without authentication", async () => {
    const response = await request(app).get("/api/cart");

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("should create and retrieve an empty active cart", async () => {
    const response = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    expect(response.body.cart).toBeDefined();
    expect(response.body.cart.status).toBe("active");
    expect(response.body.cart.items).toEqual([]);
    expect(response.body.cart.item_count).toBe(0);
    expect(Number(response.body.cart.subtotal_cents)).toBe(0);

    cartId = response.body.cart.id;
  });

  it("should return the same active cart on repeated requests", async () => {
    const response = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.cart.id).toBe(cartId);
  });

  /*
  it("should retrieve cart items and calculate the subtotal", async () => {
    // Insert a cart item directly because the add-to-cart
    // endpoint has not been implemented yet.
    await pool.query(
      `INSERT INTO cart_items (cart_id, product_id, quantity)
       VALUES ($1, $2, $3)`,
      [cartId, productId, 2],
    );

    const response = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);

    const cart = response.body.cart;

    expect(cart.item_count).toBe(1);
    expect(cart.items).toHaveLength(1);

    expect(cart.items[0].product_id).toBe(productId);
    expect(cart.items[0].title).toBe("Cart Test Vinyl");
    expect(cart.items[0].quantity).toBe(2);

    expect(Number(cart.items[0].price_cents)).toBe(2500);
    expect(Number(cart.items[0].line_total_cents)).toBe(5000);
    expect(Number(cart.subtotal_cents)).toBe(5000);
  });
  */

  it("should reject unauthenticated add-to-cart requests", async () => {
    const response = await request(app).post("/api/cart/items").send({
      product_id: productId,
      quantity: 1,
    });

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("should reject invalid product IDs and quantities", async () => {
    const invalidProduct = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        product_id: "invalid-id",
        quantity: 1,
      });

    expect(invalidProduct.status).toBe(400);

    const invalidQuantity = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        product_id: productId,
        quantity: 0,
      });

    expect(invalidQuantity.status).toBe(400);
  });

  it("should reject nonexistent products", async () => {
    const response = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        product_id: randomUUID(),
        quantity: 1,
      });

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  it("should add products, increment existing quantities, and enforce inventory limits", async () => {
    // Add one unit.
    const firstResponse = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        product_id: productId,
        quantity: 1,
      });

    expect(firstResponse.status).toBe(200);
    expect(firstResponse.body.success).toBe(true);
    expect(firstResponse.body.cart_item.quantity).toBe(1);
    expect(Number(firstResponse.body.cart_item.line_total_cents)).toBe(2500);

    // Add the same product again.
    const secondResponse = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        product_id: productId,
        quantity: 1,
      });

    expect(secondResponse.status).toBe(200);
    expect(secondResponse.body.cart_item.quantity).toBe(2);
    expect(Number(secondResponse.body.cart_item.line_total_cents)).toBe(5000);

    // Inventory is 5, so adding another 4 would exceed it.
    const excessResponse = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        product_id: productId,
        quantity: 4,
      });

    expect(excessResponse.status).toBe(409);
    expect(excessResponse.body.success).toBe(false);
    expect(excessResponse.body.available_quantity).toBe(5);
    expect(excessResponse.body.current_cart_quantity).toBe(2);

    // Verify that the cart still contains exactly 2 units.
    const cartResponse = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(cartResponse.status).toBe(200);

    const cart = cartResponse.body.cart;

    expect(cart.item_count).toBe(1);
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].product_id).toBe(productId);
    expect(cart.items[0].quantity).toBe(2);
    expect(Number(cart.subtotal_cents)).toBe(5000);
  });

  it("should update the quantity of an existing cart item", async () => {
    const response = await request(app)
      .patch(`/api/cart/items/${productId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        quantity: 3,
      });

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.cart_item.product_id).toBe(productId);
    expect(response.body.cart_item.quantity).toBe(3);
    expect(Number(response.body.cart_item.line_total_cents)).toBe(7500);

    const cartResponse = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(cartResponse.status).toBe(200);
    expect(cartResponse.body.cart.items[0].quantity).toBe(3);
    expect(Number(cartResponse.body.cart.subtotal_cents)).toBe(7500);
  });

  it("should reject invalid quantities and quantities exceeding inventory", async () => {
    const invalidResponse = await request(app)
      .patch(`/api/cart/items/${productId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        quantity: 0,
      });

    expect(invalidResponse.status).toBe(400);

    const excessResponse = await request(app)
      .patch(`/api/cart/items/${productId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        quantity: 6,
      });

    expect(excessResponse.status).toBe(409);
    expect(excessResponse.body.success).toBe(false);
    expect(excessResponse.body.available_quantity).toBe(5);
  });

  it("should reject unauthenticated cart-item removal", async () => {
    const response = await request(app).delete(`/api/cart/items/${productId}`);

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("should reject an invalid product ID when removing an item", async () => {
    const response = await request(app)
      .delete("/api/cart/items/invalid-id")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
  });

  it("should remove a product from the cart and update the subtotal", async () => {
    const response = await request(app)
      .delete(`/api/cart/items/${productId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.removed_item.product_id).toBe(productId);

    const cartResponse = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(cartResponse.status).toBe(200);
    expect(cartResponse.body.cart.items).toHaveLength(0);
    expect(cartResponse.body.cart.item_count).toBe(0);
    expect(Number(cartResponse.body.cart.subtotal_cents)).toBe(0);
  });

  it("should return 404 when removing a product that is not in the cart", async () => {
    const response = await request(app)
      .delete(`/api/cart/items/${productId}`)
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
  });

  it("should reject unauthenticated requests to clear the cart", async () => {
    const response = await request(app).delete("/api/cart");

    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
  });

  it("should clear all items while preserving the active cart", async () => {
    // Add a product first.
    const addResponse = await request(app)
      .post("/api/cart/items")
      .set("Authorization", `Bearer ${token}`)
      .send({
        product_id: productId,
        quantity: 2,
      });

    expect(addResponse.status).toBe(200);

    // Clear the cart.
    const clearResponse = await request(app)
      .delete("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(clearResponse.status).toBe(200);
    expect(clearResponse.body.success).toBe(true);

    // Verify that the cart still exists but is empty.
    const cartResponse = await request(app)
      .get("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(cartResponse.status).toBe(200);
    expect(cartResponse.body.cart.id).toBe(cartId);
    expect(cartResponse.body.cart.status).toBe("active");
    expect(cartResponse.body.cart.items).toHaveLength(0);
    expect(cartResponse.body.cart.item_count).toBe(0);
    expect(Number(cartResponse.body.cart.subtotal_cents)).toBe(0);
  });

  it("should successfully clear an already-empty cart", async () => {
    const response = await request(app)
      .delete("/api/cart")
      .set("Authorization", `Bearer ${token}`);

    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
  });
});

afterAll(async () => {
  if (userId) {
    // Delete the test user's products first.
    await pool.query(
      `DELETE FROM products
       WHERE seller_id IN (
         SELECT id FROM seller_profiles WHERE user_id = $1
       )`,
      [userId],
    );

    // Delete the user and their seller profile.
    await pool.query("DELETE FROM users WHERE id = $1", [userId]);
  }

  await pool.end();
});
