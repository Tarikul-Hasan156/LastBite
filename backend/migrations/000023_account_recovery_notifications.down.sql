-- Deliberately fail rather than discard reset/security or notification read history.
SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Account recovery downgrade requires an explicit reviewed archival procedure';
