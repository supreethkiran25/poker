# Backup & Restore Runbook
1. Export Neon PostgreSQL snapshot (`pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" > backup.dump`).
2. Verify archive (`pg_restore --list backup.dump`).
3. Restore if needed (`pg_restore --clean --if-exists --dbname="$DATABASE_URL" backup.dump`).
