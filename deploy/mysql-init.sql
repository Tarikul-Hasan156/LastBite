-- Runtime account receives no schema-changing privileges. Migrations use the
-- separate root/migration identity only through the scoped forward-only runner.
REVOKE ALL PRIVILEGES ON lastbite_staging.* FROM 'lastbite_staging'@'%';
GRANT SELECT,INSERT,UPDATE,DELETE ON lastbite_staging.* TO 'lastbite_staging'@'%';
