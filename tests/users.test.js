import { describe, it, expect, afterAll, vi, beforeEach } from "vitest";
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

const firebaseUid = `test-${randomUUID()}`;
const email = `test-${randomUUID()}@example.com`;
const token = "test-token";

let userId;

beforeEach(() => {
  firebaseAuth.verifyIdToken.mockResolvedValue({
    uid: firebaseUid,
    email,
    name: "Test User",
  });
});

describe("User API", () => {
  it("should create a user and retrieve their profile", async () => {
    const createResponse = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(createResponse.status).toBe(200);
    expect(createResponse.body.success).toBe(true);
    expect(createResponse.body.user.email).toBe(email);

    userId = createResponse.body.user.id;

    const getResponse = await request(app).get(`/api/users/${userId}`);

    /*
    expect(getResponse.status).toBe(200);
    expect(getResponse.body.user.id).toBe(userId);
    expect(getResponse.body.user.display_name).toBe("Test User");
    */

    expect(getResponse.status).toBe(200);
    expect(getResponse.body.success).toBe(true);

    // Public profile fields
    expect(getResponse.body.user.id).toBe(userId);
    expect(getResponse.body.user.display_name).toBe("Test User");

    // Private account fields must not be exposed
    expect(getResponse.body.user).not.toHaveProperty("email");
    expect(getResponse.body.user).not.toHaveProperty("firebase_uid");
  });

  it("should reject an authenticated user without an email", async () => {
    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: firebaseUid,
    });

    const response = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(response.status).toBe(400);
  });

  it("should reject requests without an authentication token", async () => {
    const response = await request(app).post("/api/users").send({});

    expect(response.status).toBe(401);
  });

  it("should return 404 for a nonexistent user", async () => {
    const response = await request(app).get(
      "/api/users/00000000-0000-0000-0000-000000000000",
    );

    expect(response.status).toBe(404);
  });

  it("should preserve existing profile fields when Firebase omits them", async () => {
    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: firebaseUid,
      email,
      name: "Original Test Name",
      picture: "https://example.com/test-avatar.jpg",
    });

    const firstResponse = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(firstResponse.status).toBe(200);

    const originalId = firstResponse.body.user.id;

    firebaseAuth.verifyIdToken.mockResolvedValue({
      uid: firebaseUid,
      email,
    });

    const secondResponse = await request(app)
      .post("/api/users")
      .set("Authorization", `Bearer ${token}`)
      .send({});

    expect(secondResponse.status).toBe(200);
    expect(secondResponse.body.user.id).toBe(originalId);

    expect(secondResponse.body.user.display_name).toBe("Original Test Name");

    expect(secondResponse.body.user.profile_image_url).toBe(
      "https://example.com/test-avatar.jpg",
    );
  });
});

afterAll(async () => {
  await pool.query("DELETE FROM users WHERE firebase_uid = $1", [firebaseUid]);
  await pool.end();
});
