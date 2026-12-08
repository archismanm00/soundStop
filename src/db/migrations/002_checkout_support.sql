-- SoundStop checkout support
-- Additive and safe to run more than once.

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS cart_id UUID
        REFERENCES carts(id) ON DELETE SET NULL;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS checkout_idempotency_key VARCHAR(255);

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS reservation_expires_at TIMESTAMPTZ;

ALTER TABLE orders
    ADD COLUMN IF NOT EXISTS inventory_reserved BOOLEAN
        NOT NULL DEFAULT FALSE;

CREATE UNIQUE INDEX IF NOT EXISTS one_checkout_idempotency_key_per_user
    ON orders(user_id, checkout_idempotency_key)
    WHERE checkout_idempotency_key IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_cart_id
    ON orders(cart_id);

CREATE INDEX IF NOT EXISTS idx_orders_reservation_expires_at
    ON orders(reservation_expires_at)
    WHERE status = 'pending';