-- Up Migration
CREATE TABLE assistant_runs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    message_id UUID NOT NULL UNIQUE,
    user_id UUID NOT NULL,
    provider VARCHAR(100) NOT NULL,
    model VARCHAR(150) NOT NULL,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    latency_ms INTEGER,
    cost_usd NUMERIC(14, 8),
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    finish_reason VARCHAR(100),
    retrieval_config JSONB NOT NULL DEFAULT '{}'::JSONB,
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT assistant_runs_status_check CHECK (status IN ('running', 'completed', 'failed')),
    CONSTRAINT assistant_runs_tokens_nonnegative CHECK (
        prompt_tokens >= 0 AND completion_tokens >= 0 AND total_tokens >= 0
    ),
    CONSTRAINT assistant_runs_latency_nonnegative CHECK (latency_ms IS NULL OR latency_ms >= 0),
    CONSTRAINT assistant_runs_cost_nonnegative CHECK (cost_usd IS NULL OR cost_usd >= 0),
    CONSTRAINT assistant_runs_message_owner_fk
        FOREIGN KEY (message_id, user_id)
        REFERENCES messages(id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX assistant_runs_user_created_idx
    ON assistant_runs (user_id, created_at DESC);

-- Down Migration
DROP TABLE IF EXISTS assistant_runs;
