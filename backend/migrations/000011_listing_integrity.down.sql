-- Retain additive listing metadata and stronger retention rules on application rollback.
-- Schema downgrade is refused if any listing exists, rather than discarding history.
CREATE TEMPORARY TABLE lastbite_listing_down_guard(id INT PRIMARY KEY);
INSERT INTO lastbite_listing_down_guard VALUES(1);
INSERT INTO lastbite_listing_down_guard SELECT 1 FROM posts LIMIT 1;
DROP TEMPORARY TABLE lastbite_listing_down_guard;
ALTER TABLE posts DROP CHECK chk_posts_price_v11,DROP CHECK chk_posts_window_v11,DROP CHECK chk_posts_publish_v11,DROP CHECK chk_posts_limit_v11,DROP CHECK chk_posts_stock_status_v11,
 DROP INDEX idx_posts_location_browse,DROP INDEX idx_posts_seller_created,DROP INDEX idx_posts_expiry,
 DROP FOREIGN KEY fk_posts_seller_profile,
 ADD CONSTRAINT fk_posts_seller FOREIGN KEY(seller_id) REFERENCES users(id) ON DELETE RESTRICT,
 MODIFY title VARCHAR(160) NOT NULL,
 MODIFY food_category ENUM('fruit_vegetable','cooked','bakery','packaged','other') NOT NULL,
 MODIFY post_type ENUM('sell','free') NOT NULL,
 MODIFY total_quantity INT UNSIGNED NOT NULL,MODIFY remaining_quantity INT UNSIGNED NOT NULL,
 MODIFY pickup_start DATETIME(3) NOT NULL,MODIFY pickup_end DATETIME(3) NOT NULL,
 MODIFY storage_type ENUM('room_temp','refrigerated','hot_held','frozen') NOT NULL,
 MODIFY status ENUM('draft','live','sold_out','closed','cancelled') NOT NULL DEFAULT 'live',
 DROP COLUMN pickup_address,DROP COLUMN city,DROP COLUMN area,DROP COLUMN material_edited_at,
 ADD CONSTRAINT chk_posts_window CHECK(pickup_end>pickup_start),
 ADD CONSTRAINT chk_posts_price CHECK(post_type='free' OR (unit_price IS NOT NULL AND unit_price>0));
