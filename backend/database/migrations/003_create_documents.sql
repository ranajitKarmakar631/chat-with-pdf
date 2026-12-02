-- Up Migration
CREATE TABLE documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    description TEXT,
    archived_at TIMESTAMPTZ,
    deleted_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT documents_title_not_blank CHECK (length(trim(title)) > 0),
    CONSTRAINT documents_id_user_id_unique UNIQUE (id, user_id)
);

CREATE INDEX documents_user_created_idx ON documents (user_id, created_at DESC)
    WHERE deleted_at IS NULL;

-- Down Migration
DROP TABLE IF EXISTS documents;
