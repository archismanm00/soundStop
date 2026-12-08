
#!/bin/sh
set -eu

: "${STRIPE_API_KEY:?STRIPE_API_KEY is required}"
: "${STRIPE_FORWARD_TO:=http://backend:5000/api/checkout/webhook}"
: "${STRIPE_WEBHOOK_SECRET_FILE:=/run/stripe/stripe-webhook-secret}"

STRIPE="/bin/stripe"

if [ ! -x "$STRIPE" ]; then
    echo "ERROR: Stripe CLI executable not found at $STRIPE"
    exit 1
fi

mkdir -p "$(dirname "$STRIPE_WEBHOOK_SECRET_FILE")"
umask 077

echo "Obtaining Stripe webhook signing secret..."

SECRET="$("$STRIPE" listen --api-key "$STRIPE_API_KEY" --print-secret)"

if [ -z "$SECRET" ]; then
    echo "ERROR: Stripe CLI did not return a webhook secret."
    exit 1
fi

printf '%s' "$SECRET" > "$STRIPE_WEBHOOK_SECRET_FILE"

echo "Webhook signing secret saved."
echo "Starting Stripe webhook forwarding..."

exec "$STRIPE" listen \
    --api-key "$STRIPE_API_KEY" \
    --events payment_intent.succeeded,payment_intent.payment_failed,checkout.session.completed \
    --forward-to "$STRIPE_FORWARD_TO"
