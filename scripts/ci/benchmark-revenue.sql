-- Copies receipt snapshots into the disposable benchmark database only.
BEGIN;
CREATE TEMP TABLE benchmark_invoice_clones ON COMMIT DROP AS
SELECT i.id AS original, uuid_generate_v4() AS id
FROM invoices i CROSS JOIN generate_series(1,9)
WHERE i.status='PAID' AND i.booking_id IS NULL;

INSERT INTO invoices(id,customer_id,payment_method,status,court_fee,product_fee,discount_amount,
                     total_amount,created_by,created_by_user,created_at,updated_at)
SELECT c.id,i.customer_id,i.payment_method,i.status,i.court_fee,i.product_fee,i.discount_amount,
       i.total_amount,i.created_by,i.created_by_user,i.created_at,i.updated_at
FROM benchmark_invoice_clones c JOIN invoices i ON i.id=c.original;

INSERT INTO invoice_details(invoice_id,product_id,product_name,product_type,quantity,unit_price,
                            discount_amount,added_by,added_by_user,stock_deducted,created_at)
SELECT c.id,d.product_id,d.product_name,d.product_type,d.quantity,d.unit_price,
       d.discount_amount,d.added_by,d.added_by_user,false,d.created_at
FROM benchmark_invoice_clones c JOIN invoice_details d ON d.invoice_id=c.original;

INSERT INTO payment_transactions(invoice_id,payment_method,transaction_id,status,amount,
                                 transaction_date,created_at,source,confirmed_by,confirmed_by_user)
SELECT c.id,p.payment_method,'BENCH-' || c.id || '-' || p.id,p.status,p.amount,
       p.transaction_date,p.created_at,p.source,p.confirmed_by,p.confirmed_by_user
FROM benchmark_invoice_clones c JOIN payment_transactions p ON p.invoice_id=c.original;
COMMIT;
