ALTER TABLE product_images
    ADD COLUMN image_data BYTEA,
    ADD COLUMN mime_type VARCHAR(50),
    ADD COLUMN file_name VARCHAR(255),
    ADD COLUMN file_size INTEGER;

ALTER TABLE product_images
    ADD CONSTRAINT product_images_binary_metadata_check
    CHECK (
        image_data IS NULL
        OR (
            mime_type IN ('image/jpeg', 'image/png', 'image/webp')
            AND file_size > 0
            AND file_size <= 5242880
        )
    );

CREATE INDEX idx_product_images_product_order
ON product_images(product_id, display_order, created_at);