-- name: ListDailyPaidSalesInRange :many
SELECT
    (DATE_TRUNC('day', p.paid_at AT TIME ZONE 'UTC'))::date AS sale_date,
    COALESCE(SUM(o.total_amount), 0)::BIGINT AS total_satang
FROM payments p
INNER JOIN orders o ON o.id = p.order_id
WHERE p.paid_at >= $1
  AND p.paid_at < $2
GROUP BY 1
ORDER BY 1;

-- name: ListPaymentTotalsByMethodInRange :many
SELECT
    p.method,
    COALESCE(SUM(o.total_amount), 0)::BIGINT AS total_satang,
    COUNT(*)::BIGINT AS transaction_count
FROM payments p
INNER JOIN orders o ON o.id = p.order_id
WHERE p.paid_at >= $1
  AND p.paid_at < $2
GROUP BY p.method
ORDER BY p.method;

-- name: ListRecentPaidOrdersInRange :many
SELECT
    o.id,
    p.method,
    o.total_amount,
    p.paid_at
FROM payments p
INNER JOIN orders o ON o.id = p.order_id
WHERE p.paid_at >= $1
  AND p.paid_at < $2
ORDER BY p.paid_at DESC
LIMIT 4;

-- name: ListStockAttentionVariants :many
WITH levels AS (
    SELECT
        v.id,
        v.name AS variant_name,
        v.sku,
        p.name AS product_name,
        COALESCE(SUM(il.quantity_change), 0)::BIGINT AS stock_level
    FROM variants v
    INNER JOIN products p ON p.id = v.product_id
    LEFT JOIN inventory_ledger il ON il.variant_id = v.id
    WHERE v.is_active = TRUE
      AND p.is_active = TRUE
    GROUP BY v.id, v.name, v.sku, p.name
)
SELECT
    id,
    variant_name,
    sku,
    product_name,
    stock_level
FROM levels
WHERE stock_level = 0
   OR (stock_level > 0 AND stock_level < 10)
ORDER BY
    CASE WHEN stock_level = 0 THEN 0 ELSE 1 END,
    stock_level ASC,
    product_name ASC,
    variant_name ASC
LIMIT 5;

-- name: CountStockAttention :one
WITH levels AS (
    SELECT
        v.id,
        COALESCE(SUM(il.quantity_change), 0)::BIGINT AS stock_level
    FROM variants v
    INNER JOIN products p ON p.id = v.product_id
    LEFT JOIN inventory_ledger il ON il.variant_id = v.id
    WHERE v.is_active = TRUE
      AND p.is_active = TRUE
    GROUP BY v.id
)
SELECT
    COUNT(*) FILTER (WHERE stock_level = 0)::BIGINT AS out_of_stock_count,
    COUNT(*) FILTER (WHERE stock_level > 0 AND stock_level < 10)::BIGINT AS low_stock_count
FROM levels
WHERE stock_level = 0
   OR (stock_level > 0 AND stock_level < 10);