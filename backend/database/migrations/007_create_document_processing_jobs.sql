-- Up Migration
CREATE TABLE document_processing_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_version_id UUID NOT NULL,
    user_id UUID NOT NULL,
    queue_job_id VARCHAR(255),
    job_type VARCHAR(30) NOT NULL DEFAULT 'ingest_pdf',
    status VARCHAR(20) NOT NULL DEFAULT 'pending',
    stage VARCHAR(30),
    attempts INTEGER NOT NULL DEFAULT 0,
    max_attempts INTEGER NOT NULL DEFAULT 3,
    payload JSONB NOT NULL DEFAULT '{}'::JSONB,
    error_code VARCHAR(100),
    error_message TEXT,
    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT document_processing_jobs_status_check
        CHECK (status IN ('pending', 'running', 'completed', 'failed')),
    CONSTRAINT document_processing_jobs_stage_check
        CHECK (stage IS NULL OR stage IN ('download', 'extract', 'chunk', 'embed', 'finalize')),
    CONSTRAINT document_processing_jobs_attempts_check
        CHECK (attempts >= 0 AND max_attempts > 0 AND attempts <= max_attempts),
    CONSTRAINT document_processing_jobs_document_owner_fk
        FOREIGN KEY (document_version_id, user_id)
        REFERENCES document_versions(id, user_id)
        ON DELETE CASCADE
);

CREATE UNIQUE INDEX document_processing_jobs_queue_id_unique_idx
    ON document_processing_jobs (queue_job_id)
    WHERE queue_job_id IS NOT NULL;
CREATE UNIQUE INDEX document_processing_jobs_one_active_idx
    ON document_processing_jobs (document_version_id, job_type)
    WHERE status IN ('pending', 'running');
CREATE INDEX document_processing_jobs_status_created_idx
    ON document_processing_jobs (status, created_at);
CREATE INDEX document_processing_jobs_user_created_idx
    ON document_processing_jobs (user_id, created_at DESC);

-- Down Migration
DROP TABLE IF EXISTS document_processing_jobs;
