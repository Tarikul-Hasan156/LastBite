ALTER TABLE posts ADD ml_produce VARCHAR(24) NULL,
 ADD CONSTRAINT chk_post_produce CHECK (ml_produce IS NULL OR ml_produce IN ('banana','bittermelon','cucumber','eggplant','orange','papaya','pineapple','tomato','unsupported'));
-- Legacy results stay private. Only a reviewed publish can set this grant.
ALTER TABLE ml_reports ADD publication_granted BOOLEAN NOT NULL DEFAULT FALSE,
 ADD INDEX idx_ml_public(post_id,image_id,publication_granted,is_current);
