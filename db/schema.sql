-- SmartStock single-store workspace; all monetary values in GBP pence.
CREATE TABLE IF NOT EXISTS ss_workspace (
  id integer PRIMARY KEY CHECK (id=1),
  revision integer NOT NULL DEFAULT 0,
  digest text,
  snapshot jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO ss_workspace(id) VALUES(1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS ss_products (
  store_id text NOT NULL, sku text NOT NULL, barcode text,
  name text NOT NULL, stock integer NOT NULL CHECK(stock>=0),
  cost_pence integer NOT NULL CHECK(cost_pence>=0), price_pence integer NOT NULL CHECK(price_pence>=0),
  details jsonb NOT NULL, PRIMARY KEY(store_id,sku)
);
CREATE UNIQUE INDEX IF NOT EXISTS ss_product_barcode ON ss_products(store_id,barcode) WHERE barcode IS NOT NULL;
CREATE TABLE IF NOT EXISTS ss_receipts (
  id text PRIMARY KEY, sold_at timestamptz NOT NULL, store_id text NOT NULL,
  method text NOT NULL CHECK(method IN ('Cash','Card')), total_pence integer NOT NULL CHECK(total_pence>=0),
  voided boolean NOT NULL DEFAULT false, payload jsonb NOT NULL
);
CREATE INDEX IF NOT EXISTS ss_receipts_date ON ss_receipts(sold_at);
CREATE TABLE IF NOT EXISTS ss_receipt_lines (
  receipt_id text REFERENCES ss_receipts(id), line_no integer NOT NULL,
  sku text NOT NULL, name text NOT NULL, qty integer NOT NULL CHECK(qty>0),
  price_pence integer NOT NULL CHECK(price_pence>=0), total_pence integer NOT NULL CHECK(total_pence>=0),
  PRIMARY KEY(receipt_id,line_no)
);
CREATE TABLE IF NOT EXISTS ss_stock_movements (
  id text PRIMARY KEY, store_id text NOT NULL, sku text NOT NULL,
  movement_type text NOT NULL, qty integer NOT NULL, details jsonb NOT NULL
);
CREATE OR REPLACE VIEW ss_daily_sales AS
SELECT (sold_at AT TIME ZONE 'Europe/London')::date AS sale_date, store_id,
 count(*) FILTER (WHERE NOT voided) AS transactions,
 coalesce(sum(total_pence) FILTER (WHERE NOT voided),0) AS revenue_pence,
 count(*) FILTER (WHERE voided) AS voids
FROM ss_receipts GROUP BY 1,2;
