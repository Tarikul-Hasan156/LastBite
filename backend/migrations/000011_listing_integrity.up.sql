-- Drafts require only an established seller owner. Publish validation is conditional.
ALTER TABLE posts
 DROP CHECK chk_posts_price, DROP CHECK chk_posts_window,
 MODIFY title VARCHAR(160) NULL,
 MODIFY food_category ENUM('fruit_vegetable','cooked','bakery','packaged','other') NULL,
 MODIFY post_type ENUM('sell','free') NULL,
 MODIFY total_quantity INT UNSIGNED NULL, MODIFY remaining_quantity INT UNSIGNED NULL,
 MODIFY pickup_start DATETIME(3) NULL, MODIFY pickup_end DATETIME(3) NULL,
 MODIFY cooked_at DATETIME(3) NULL,
 MODIFY storage_type ENUM('room_temp','refrigerated','hot_held','frozen') NULL,
 MODIFY status ENUM('draft','live','sold_out','closed','cancelled','hidden') NOT NULL DEFAULT 'draft',
 ADD pickup_address VARCHAR(500) NULL, ADD city VARCHAR(120) NULL, ADD area VARCHAR(120) NULL,
 ADD material_edited_at DATETIME(3) NULL,
 MODIFY created_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
 MODIFY updated_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
 MODIFY deleted_at DATETIME(3) NULL,
 DROP FOREIGN KEY fk_posts_seller,
 ADD CONSTRAINT fk_posts_seller_profile FOREIGN KEY(seller_id) REFERENCES seller_profiles(user_id) ON DELETE RESTRICT,
 ADD CONSTRAINT chk_posts_price_v11 CHECK (status='draft' OR (post_type IS NOT NULL AND ((post_type='free' AND unit_price IS NULL) OR (post_type='sell' AND unit_price IS NOT NULL AND unit_price>0)))),
 ADD CONSTRAINT chk_posts_window_v11 CHECK ((pickup_start IS NULL OR pickup_end IS NULL OR pickup_end>pickup_start) AND (status NOT IN ('live','sold_out') OR (pickup_start IS NOT NULL AND pickup_end IS NOT NULL))),
 ADD CONSTRAINT chk_posts_publish_v11 CHECK (status NOT IN ('live','sold_out') OR (
 title IS NOT NULL AND CHAR_LENGTH(TRIM(title))>0 AND food_category IS NOT NULL AND
 total_quantity IS NOT NULL AND total_quantity>0 AND remaining_quantity IS NOT NULL AND
 storage_type IS NOT NULL AND consume_within_hours IS NOT NULL AND consume_within_hours>0 AND
 pickup_address IS NOT NULL AND CHAR_LENGTH(TRIM(pickup_address))>0 AND
 city IS NOT NULL AND CHAR_LENGTH(TRIM(city))>0 AND area IS NOT NULL AND CHAR_LENGTH(TRIM(area))>0 AND
 (food_category<>'cooked' OR cooked_at IS NOT NULL))),
 ADD CONSTRAINT chk_posts_limit_v11 CHECK(max_per_user>0 AND version>0),
 ADD CONSTRAINT chk_posts_stock_status_v11 CHECK(status<>'sold_out' OR remaining_quantity=0),
 ADD INDEX idx_posts_location_browse(status,food_category,city,pickup_end),
 ADD INDEX idx_posts_seller_created(seller_id,status,created_at),
 ADD INDEX idx_posts_expiry(status,pickup_end,id);
