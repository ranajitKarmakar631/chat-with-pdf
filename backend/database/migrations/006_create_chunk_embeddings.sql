-- Up Migration
-- IMPORTANT: VECTOR(1536) must match the embedding model's output dimensions.
CREATE TABLE chunk_embeddings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL,
    user_id UUID NOT NULL,
    embedding_model VARCHAR(150) NOT NULL,
    embedding VECTOR(1536) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chunk_embeddings_chunk_model_unique UNIQUE (chunk_id, embedding_model),
    CONSTRAINT chunk_embeddings_id_user_id_unique UNIQUE (id, user_id),
    CONSTRAINT chunk_embeddings_chunk_owner_fk
        FOREIGN KEY (chunk_id, user_id)
        REFERENCES document_chunks(id, user_id)
        ON DELETE CASCADE
);

CREATE INDEX chunk_embeddings_user_model_idx
    ON chunk_embeddings (user_id, embedding_model);
CREATE INDEX chunk_embeddings_hnsw_cosine_idx
    ON chunk_embeddings USING hnsw (embedding vector_cosine_ops);

-- Down Migration
DROP TABLE IF EXISTS chunk_embeddings;
