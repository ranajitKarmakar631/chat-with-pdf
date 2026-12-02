-- Up Migration
CREATE TABLE chat_documents (
    chat_id UUID NOT NULL,
    document_version_id UUID NOT NULL,
    user_id UUID NOT NULL,
    added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chat_documents_pk PRIMARY KEY (chat_id, document_version_id),
    CONSTRAINT chat_documents_chat_version_user_unique UNIQUE (chat_id, document_version_id, user_id),
    CONSTRAINT chat_documents_chat_owner_fk
        FOREIGN KEY (chat_id, user_id)
        REFERENCES chat_sessions(id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT chat_documents_version_owner_fk
        FOREIGN KEY (document_version_id, user_id)
        REFERENCES document_versions(id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX chat_documents_version_idx
    ON chat_documents (document_version_id);
CREATE INDEX chat_documents_user_chat_idx
    ON chat_documents (user_id, chat_id);

-- Down Migration
DROP TABLE IF EXISTS chat_documents;
