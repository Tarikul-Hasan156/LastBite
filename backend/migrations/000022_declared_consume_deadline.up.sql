-- Explicit Seller declaration only. Never derive a deadline from legacy hours.
ALTER TABLE posts ADD COLUMN consume_by DATETIME(3) NULL;
