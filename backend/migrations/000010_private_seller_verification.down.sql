CREATE TEMPORARY TABLE lastbite_verification_down_guard (id INT PRIMARY KEY);
INSERT INTO lastbite_verification_down_guard VALUES (1);
INSERT INTO lastbite_verification_down_guard SELECT 1 FROM seller_verification_documents LIMIT 1;
INSERT INTO lastbite_verification_down_guard SELECT 1 FROM seller_profiles
  WHERE shop_phone IS NOT NULL OR city IS NOT NULL OR area IS NOT NULL LIMIT 1;
DROP TEMPORARY TABLE lastbite_verification_down_guard;
DROP TABLE seller_verification_documents;
ALTER TABLE seller_profiles DROP COLUMN shop_phone, DROP COLUMN city, DROP COLUMN area, DROP FOREIGN KEY fk_seller_user_retained, ADD CONSTRAINT fk_seller_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE RESTRICT;
-- Keep millisecond timestamps and RESTRICT semantics. Do not reintroduce cascading evidence deletion.

