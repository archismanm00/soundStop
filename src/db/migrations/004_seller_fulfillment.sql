
-- SoundStop seller fulfillment support
-- Additive and safe to run more than once.

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS fulfillment_status VARCHAR(20)
        NOT NULL DEFAULT 'unfulfilled';

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS shipping_carrier VARCHAR(80);

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(120);

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS shipped_at TIMESTAMPTZ;

ALTER TABLE order_items
    ADD COLUMN IF NOT EXISTS delivered_at TIMESTAMPTZ;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'order_items_fulfillment_status_check'
    ) THEN
        ALTER TABLE order_items
            ADD CONSTRAINT order_items_fulfillment_status_check
            CHECK (
                fulfillment_status IN (
                    'unfulfilled',
                    'processing',
                    'shipped',
                    'delivered'
                )
            );
    END IF;
END
$$;

CREATE INDEX IF NOT EXISTS idx_order_items_seller_fulfillment
    ON order_items(seller_id, fulfillment_status);
