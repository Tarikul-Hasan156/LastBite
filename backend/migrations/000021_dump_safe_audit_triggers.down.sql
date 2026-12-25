-- Behavioral rollback needs no DDL: version 20 enforces the identical SIGNAL
-- rules. Retain dump-safe bodies rather than reintroducing broken recovery SQL.
SELECT 1;
