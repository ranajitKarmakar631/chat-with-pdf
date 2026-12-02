-- Up Migration
CREATE TABLE chat_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL DEFAULT 'New Chat',
    status VARCHAR(20) NOT NULL DEFAULT 'active',
    last_message_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chat_sessions_title_not_blank CHECK (length(trim(title)) > 0),
    CONSTRAINT chat_sessions_status_check CHECK (status IN ('active', 'archived')),
    CONSTRAINT chat_sessions_id_user_id_unique UNIQUE (id, user_id)
);

CREATE INDEX chat_sessions_user_recent_idx
    ON chat_sessions (user_id, last_message_at DESC NULLS LAST, created_at DESC);

-- Down Migration
DROP TABLE IF EXISTS chat_sessions;
