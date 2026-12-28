ALTER TABLE payments
    DROP CONSTRAINT payments_transfer_slip_check,
    DROP COLUMN slip_content_type,
    DROP COLUMN slip_photo;
