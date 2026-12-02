-- Up Migration
CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chat_id UUID NOT NULL,
    user_id UUID NOT NULL,
    sender_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL,
    content TEXT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'completed',
    client_message_id UUID,
    metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT messages_role_check CHECK (role IN ('user', 'assistant', 'system', 'tool')),
    CONSTRAINT messages_status_check CHECK (status IN ('pending', 'streaming', 'completed', 'failed')),
    CONSTRAINT messages_sender_check CHECK (
        (role = 'user' AND sender_id = user_id)
        OR (role <> 'user' AND sender_id IS NULL)
    ),
    CONSTRAINT messages_chat_owner_fk
        FOREIGN KEY (chat_id, user_id)
        REFERENCES chat_sessions(id, user_id)
        ON DELETE CASCADE,
    CONSTRAINT messages_id_user_id_unique UNIQUE (id, user_id),
    CONSTRAINT messages_id_chat_user_unique UNIQUE (id, chat_id, user_id)
);

CREATE INDEX messages_chat_history_idx
    ON messages (chat_id, created_at, id);
CREATE INDEX messages_user_history_idx
    ON messages (user_id, created_at DESC);
CREATE UNIQUE INDEX messages_client_idempotency_idx
    ON messages (chat_id, user_id, client_message_id)
    WHERE client_message_id IS NOT NULL AND role = 'user';

-- Down Migration
DROP TABLE IF EXISTS messages;
