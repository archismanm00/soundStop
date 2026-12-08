import Stripe from "stripe";
import fs from "node:fs";

let stripeClient;

export function getStripeClient() {
  const secretKey = process.env.STRIPE_SECRET_KEY;

  if (!secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }

  if (!secretKey.startsWith("sk_test_")) {
    throw new Error("SoundStop only supports Stripe test-mode secret keys");
  }

  if (!stripeClient) {
    stripeClient = new Stripe(secretKey);
  }

  return stripeClient;
}

export function getStripeWebhookSecret() {
  const secretFile = process.env.STRIPE_WEBHOOK_SECRET_FILE;

  let secret;

  if (secretFile) {
    try {
      secret = fs.readFileSync(secretFile, "utf8").trim();
    } catch (error) {
      throw new Error(
        `Unable to read Stripe webhook secret file: ${error.message}`,
      );
    }
  } else {
    secret = process.env.STRIPE_WEBHOOK_SECRET;
  }

  if (!secret) {
    throw new Error("Stripe webhook signing secret is not configured");
  }

  if (!secret.startsWith("whsec_")) {
    throw new Error("Invalid Stripe webhook signing secret");
  }

  return secret;
}
