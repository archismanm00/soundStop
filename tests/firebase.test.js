import { describe, it, expect } from "vitest";
import { firebaseAuth } from "../src/config/firebase.js";

describe("Firebase configuration", () => {
  it("initializes Firebase Admin Authentication", () => {
    expect(firebaseAuth).toBeDefined();
    expect(typeof firebaseAuth.verifyIdToken).toBe("function");
  });
});
