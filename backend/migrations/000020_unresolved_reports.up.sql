-- Historical duplicates must be resolved explicitly before applying this index.
-- MySQL rejects index creation rather than deleting or merging historical reports.
ALTER TABLE reports
 ADD unresolved_target_id BIGINT UNSIGNED GENERATED ALWAYS AS
 (CASE WHEN status IN ('open','in_review') THEN COALESCE(target_post_id,target_user_id) ELSE NULL END) STORED,
 ADD UNIQUE KEY uq_reports_unresolved(reporter_user_id,target_type,unresolved_target_id);
