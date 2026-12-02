-- Up Migration
CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL,
    display_name VARCHAR(150),
    password_hash TEXT,
    refresh_token TEXT,
    email_verified_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT users_email_not_blank CHECK (length(trim(email)) > 0),
    CONSTRAINT users_id_user_id_unique UNIQUE (id)
);

CREATE UNIQUE INDEX users_email_lower_unique_idx ON users (lower(email));

-- Down Migration
DROP TABLE IF EXISTS users;
