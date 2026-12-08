import { describe, it, expect } from "vitest";
import { validateEnv } from "../src/config/env.js";

const validEnv = {
    DATABASE_URL: "postgresql://soundstop:password@db:5432/soundstop",
    FIREBASE_PROJECT_ID: "soundstop",
    STRIPE_SECRET_KEY: "sk_test_example",
    STRIPE_WEBHOOK_SECRET: "whsec_example",
    PORT: "5000",
    FRONTEND_URL: "http://localhost:3000",
    CHECKOUT_SHIPPING_CENTS: "0",
    CHECKOUT_TAX_RATE_BPS: "0",
};

describe("Environment configuration", () => {
    it("accepts valid configuration", () => {
        expect(validateEnv(validEnv)).toBe(true);
    });

    it("rejects missing required configuration", () => {
        const env = { ...validEnv };
        delete env.DATABASE_URL;

        expect(() => validateEnv(env)).toThrow(
            "DATABASE_URL"
        );
    });

    it("rejects Stripe live-mode keys", () => {
        const env = {
            ...validEnv,
            STRIPE_SECRET_KEY: "sk_live_example",
        };

        expect(() => validateEnv(env)).toThrow(
            "test-mode secret key"
        );
    });

    it("rejects invalid PostgreSQL URLs", () => {
        const env = {
            ...validEnv,
            DATABASE_URL: "https://example.com",
        };

        expect(() => validateEnv(env)).toThrow(
            "DATABASE_URL must use PostgreSQL"
        );
    });

    it("rejects invalid ports", () => {
        const env = {
            ...validEnv,
            PORT: "70000",
        };

        expect(() => validateEnv(env)).toThrow("PORT");
    });

    it("rejects invalid checkout tax configuration", () => {
        const env = {
            ...validEnv,
            CHECKOUT_TAX_RATE_BPS: "12000",
        };

        expect(() => validateEnv(env)).toThrow(
            "CHECKOUT_TAX_RATE_BPS"
        );
    });

    it("accepts multiple frontend origins", () => {
        const env = {
            ...validEnv,
            FRONTEND_URLS:
                "http://localhost:3000,https://soundstop.example.com",
        };

        expect(validateEnv(env)).toBe(true);
    });
});
