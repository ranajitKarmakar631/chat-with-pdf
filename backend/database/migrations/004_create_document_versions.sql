-- Up Migration
CREATE TABLE document_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL,
    user_id UUID NOT NULL,
    version_number INTEGER NOT NULL,
    original_filename VARCHAR(255) NOT NULL,
    storage_provider VARCHAR(50) NOT NULL DEFAULT 's3',
    storage_key TEXT NOT NULL,
    checksum_sha256 CHAR(64) NOT NULL,
    mime_type VARCHAR(100) NOT NULL DEFAULT 'application/pdf',
    file_size_bytes BIGINT NOT NULL,
    page_count INTEGER,
    processing_status VARCHAR(30) NOT NULL DEFAULT 'pending',
    processing_error TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT document_versions_version_positive CHECK (version_number > 0),
    CONSTRAINT document_versions_file_size_positive CHECK (file_size_bytes > 0),
    CONSTRAINT document_versions_page_count_nonnegative CHECK (page_count IS NULL OR page_count >= 0),
    CONSTRAINT document_versions_pdf_mime CHECK (mime_type = 'application/pdf'),
    CONSTRAINT document_versions_status_check CHECK (
        processing_status IN ('pending', 'extracting', 'chunking', 'embedding', 'ready', 'failed')
    ),
    CONSTRAINT document_versions_document_version_unique UNIQUE (document_id, version_number),
    CONSTRAINT document_versions_id_user_id_unique UNIQUE (id, user_id),
    CONSTRAINT document_versions_document_owner_fk
        FOREIGN KEY (document_id, user_id)
        REFERENCES documents(id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX document_versions_document_idx
    ON document_versions (document_id, version_number DESC);
CREATE INDEX document_versions_user_status_idx
    ON document_versions (user_id, processing_status, created_at DESC);
CREATE UNIQUE INDEX document_versions_storage_location_unique_idx
    ON document_versions (storage_provider, storage_key);

-- Down Migration
DROP TABLE IF EXISTS document_versions;
