-- Read-only local MySQL/Workbench verification. No CREATE, ALTER, DROP or data writes.
SELECT @@hostname AS server_host, @@port AS server_port, VERSION() AS server_version, @@server_uuid AS server_uuid;
SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE LOWER(SCHEMA_NAME) LIKE '%lastbite%';
SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA='lastbite' ORDER BY TABLE_NAME;
-- After lastbite exists and migration tracking is present:
SELECT version, dirty FROM lastbite.schema_migrations;
