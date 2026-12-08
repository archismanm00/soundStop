import { describe, it, expect, vi } from "vitest";
import request from "supertest";

vi.mock("../src/config/stripe.js", () => ({
  getStripeClient: vi.fn(() => ({
    webhooks: {
      constructEvent: vi.fn(() => {
        throw new Error("Invalid webhook signature");
      }),
    },
  })),
  getStripeWebhookSecret: vi.fn(() => "whsec_test_only"),
}));

import app from "../src/app.js";

describe("Checkout API", () => {
  it("rejects unauthenticated checkout previews", async () => {
    const response = await request(app)
      .post("/api/checkout/preview")
      .send({});

    expect(response.status).toBe(401);
  });

  it("rejects unauthenticated checkout sessions", async () => {
    const response = await request(app)
      .post("/api/checkout/session")
      .send({});

    expect(response.status).toBe(401);
  });

  it("rejects unauthenticated checkout status requests", async () => {
    const response = await request(app)
      .get("/api/checkout/00000000-0000-4000-8000-000000000001");

    expect(response.status).toBe(401);
  });

  it("rejects invalid Stripe webhook signatures", async () => {
    const response = await request(app)
      .post("/api/checkout/webhook")
      .set("Content-Type", "application/json")
      .set("stripe-signature", "invalid-signature")
      .send('{"id":"evt_test","type":"checkout.session.completed"}');

    expect(response.status).not.toBe(200);
    expect(response.status).not.toBe(201);
  });
});
