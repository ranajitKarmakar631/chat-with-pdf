-- Up Migration
CREATE TABLE document_chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_version_id UUID NOT NULL,
    user_id UUID NOT NULL,
    chunk_index INTEGER NOT NULL,
    content TEXT NOT NULL,
    page_start INTEGER,
    page_end INTEGER,
    token_count INTEGER,
    char_start INTEGER,
    char_end INTEGER,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT document_chunks_index_nonnegative CHECK (chunk_index >= 0),
    CONSTRAINT document_chunks_content_not_empty CHECK (length(trim(content)) > 0),
    CONSTRAINT document_chunks_pages_valid CHECK (
        (page_start IS NULL AND page_end IS NULL)
        OR (page_start IS NOT NULL AND page_start > 0 AND page_end IS NOT NULL AND page_end >= page_start)
    ),
    CONSTRAINT document_chunks_token_count_nonnegative CHECK (token_count IS NULL OR token_count >= 0),
    CONSTRAINT document_chunks_char_range_valid CHECK (
        (char_start IS NULL AND char_end IS NULL)
        OR (char_start IS NOT NULL AND char_start >= 0 AND char_end IS NOT NULL AND char_end >= char_start)
    ),
    CONSTRAINT document_chunks_version_index_unique UNIQUE (document_version_id, chunk_index),
    CONSTRAINT document_chunks_id_user_id_unique UNIQUE (id, user_id),
    CONSTRAINT document_chunks_id_version_user_unique UNIQUE (id, document_version_id, user_id),
    CONSTRAINT document_chunks_version_owner_fk
        FOREIGN KEY (document_version_id, user_id)
        REFERENCES document_versions(id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX document_chunks_version_idx
    ON document_chunks (document_version_id, chunk_index);
CREATE INDEX document_chunks_user_version_idx
    ON document_chunks (user_id, document_version_id);

-- Down Migration
DROP TABLE IF EXISTS document_chunks;
