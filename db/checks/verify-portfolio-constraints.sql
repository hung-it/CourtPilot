BEGIN READ ONLY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_index
        WHERE indexrelid = 'uq_booking_slot'::regclass AND indisunique AND indisvalid
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_index
        WHERE indexrelid = 'uq_transaction_id'::regclass AND indisunique AND indisvalid
    ) THEN
        RAISE EXCEPTION 'Slot and gateway transaction uniqueness must be enforced';
    END IF;
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'payment_transactions'::regclass AND conname = 'chk_payment_target' AND convalidated
    ) OR NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conrelid = 'products'::regclass AND contype = 'c' AND convalidated
          AND pg_get_constraintdef(oid) LIKE '%stock_quantity >= 0%'
    ) THEN
        RAISE EXCEPTION 'Payment ownership and stock invariants must be enforced';
    END IF;
END $$;

EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM booking_details
WHERE (booking_date, court_id, time_slot_id) =
      (SELECT booking_date, court_id, time_slot_id FROM booking_details ORDER BY id LIMIT 1);

EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM payment_transactions
WHERE transaction_id = (SELECT transaction_id FROM payment_transactions
                        WHERE transaction_id IS NOT NULL ORDER BY transaction_id LIMIT 1);

EXPLAIN (ANALYZE, BUFFERS)
SELECT id, stock_quantity FROM products WHERE type = 'GOODS' AND stock_quantity > 0;

COMMIT;
