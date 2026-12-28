ALTER TABLE payments
    ADD COLUMN slip_photo BYTEA,
    ADD COLUMN slip_content_type TEXT,
    ADD CONSTRAINT payments_transfer_slip_check CHECK (
        (slip_photo IS NULL AND slip_content_type IS NULL)
        OR (
            method = 'promptpay'
            AND slip_photo IS NOT NULL
            AND octet_length(slip_photo) BETWEEN 1 AND 3145728
            AND slip_content_type IS NOT NULL
            AND slip_content_type IN ('image/jpeg', 'image/png')
        )
    );
