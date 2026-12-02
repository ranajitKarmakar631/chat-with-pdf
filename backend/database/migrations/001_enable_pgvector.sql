-- Up Migration
CREATE EXTENSION IF NOT EXISTS vector;

-- Down Migration
-- Intentionally keep the pgvector extension installed. Other objects or applications
-- in this database may depend on it; remove it manually only during database teardown.
