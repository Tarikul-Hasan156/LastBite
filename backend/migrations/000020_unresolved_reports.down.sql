-- Does not remove report records or their history.
ALTER TABLE reports DROP INDEX uq_reports_unresolved, DROP COLUMN unresolved_target_id;
