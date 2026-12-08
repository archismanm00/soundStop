SELECT column_name, data_type
FROM information_schema.columns
WHERE table_name = 'orders'
AND column_name IN (
    'cart_id',
    'checkout_idempotency_key',
    'reservation_expires_at',
    'inventory_reserved'
)
ORDER BY column_name;
