import { existsSync } from "node:fs";
import { isAbsolute, resolve } from "node:path";

export function validateEnv(env = process.env) {
  const errors = [];

  const required = ["DATABASE_URL", "FIREBASE_PROJECT_ID", "STRIPE_SECRET_KEY"];

  for (const key of required) {
    if (!env[key] || !env[key].trim()) {
      errors.push(`Missing required environment variable: ${key}`);
    }
  }

  const webhookSecret = env.STRIPE_WEBHOOK_SECRET;
  const webhookSecretFile = env.STRIPE_WEBHOOK_SECRET_FILE;

  if (
    (!webhookSecret || !webhookSecret.trim()) &&
    (!webhookSecretFile || !webhookSecretFile.trim())
  ) {
    errors.push(
      "Either STRIPE_WEBHOOK_SECRET or STRIPE_WEBHOOK_SECRET_FILE must be configured",
    );
  }

  if (env.DATABASE_URL) {
    try {
      const databaseUrl = new URL(env.DATABASE_URL);

      if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
        errors.push("DATABASE_URL must use PostgreSQL");
      }
    } catch {
      errors.push("DATABASE_URL is not a valid URL");
    }
  }

  if (env.STRIPE_SECRET_KEY && !env.STRIPE_SECRET_KEY.startsWith("sk_test_")) {
    errors.push("STRIPE_SECRET_KEY must be a Stripe test-mode secret key");
  }

  if (webhookSecret && !webhookSecret.startsWith("whsec_")) {
    errors.push("STRIPE_WEBHOOK_SECRET is invalid");
  }

  if (webhookSecretFile && !webhookSecretFile.trim()) {
    errors.push("STRIPE_WEBHOOK_SECRET_FILE cannot be empty");
  }

  const port = Number(env.PORT || 5000);

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push("PORT must be an integer between 1 and 65535");
  }

  const numericSettings = [
    ["CHECKOUT_SHIPPING_CENTS", 0, Number.MAX_SAFE_INTEGER],
    ["CHECKOUT_TAX_RATE_BPS", 0, 10000],
  ];

  for (const [key, min, max] of numericSettings) {
    if (env[key] === undefined) continue;

    const value = Number(env[key]);

    if (!Number.isSafeInteger(value) || value < min || value > max) {
      errors.push(`${key} must be an integer between ${min} and ${max}`);
    }
  }

  const frontendOrigins = (
    env.FRONTEND_URLS ||
    env.FRONTEND_URL ||
    "http://localhost:3000"
  )
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

  for (const origin of frontendOrigins) {
    try {
      const parsed = new URL(origin);

      if (
        !["http:", "https:"].includes(parsed.protocol) ||
        parsed.origin !== origin
      ) {
        errors.push(
          "FRONTEND_URL/FRONTEND_URLS must contain valid HTTP(S) origins without paths",
        );
        break;
      }
    } catch {
      errors.push("FRONTEND_URL/FRONTEND_URLS contains an invalid URL");
      break;
    }
  }

  // Local service-account credentials are optional when cloud ADC is used.
  if (env.GOOGLE_APPLICATION_CREDENTIALS) {
    const credentialsPath = isAbsolute(env.GOOGLE_APPLICATION_CREDENTIALS)
      ? env.GOOGLE_APPLICATION_CREDENTIALS
      : resolve(env.GOOGLE_APPLICATION_CREDENTIALS);

    if (!existsSync(credentialsPath)) {
      errors.push("GOOGLE_APPLICATION_CREDENTIALS points to a missing file");
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `SoundStop environment validation failed:\n- ${errors.join("\n- ")}`,
    );
  }

  return true;
}
