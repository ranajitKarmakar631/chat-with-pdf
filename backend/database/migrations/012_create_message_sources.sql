-- Up Migration
CREATE TABLE message_sources (
    message_id UUID NOT NULL,
    chat_id UUID NOT NULL,
    document_version_id UUID NOT NULL,
    chunk_id UUID NOT NULL,
    user_id UUID NOT NULL,
    rank INTEGER NOT NULL,
    similarity_score DOUBLE PRECISION,
    citation_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT message_sources_pk PRIMARY KEY (message_id, rank),
    CONSTRAINT message_sources_message_chunk_unique UNIQUE (message_id, chunk_id),
    CONSTRAINT message_sources_rank_positive CHECK (rank > 0),
    CONSTRAINT message_sources_message_chat_owner_fk
        FOREIGN KEY (message_id, chat_id, user_id)
        REFERENCES messages(id, chat_id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT message_sources_chat_document_fk
        FOREIGN KEY (chat_id, document_version_id, user_id)
        REFERENCES chat_documents(chat_id, document_version_id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT message_sources_chunk_version_owner_fk
        FOREIGN KEY (chunk_id, document_version_id, user_id)
        REFERENCES document_chunks(id, document_version_id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX message_sources_chunk_idx ON message_sources (chunk_id);
CREATE INDEX message_sources_user_message_idx ON message_sources (user_id, message_id);

-- Down Migration
DROP TABLE IF EXISTS message_sources;
