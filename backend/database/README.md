# PDF Chat database folder

PostgreSQL schema for a public, user-owned PDF chat platform using `pgvector` and `node-pg-migrate`.

## Included

- Ordered SQL migrations for pgvector, users, documents, document versions, chunks, embeddings, processing jobs, chats, messages, assistant runs, and citations.
- Composite foreign keys that keep a user's chats, documents, chunks, and citations associated with the same user. Citations are also constrained to PDFs attached to the cited message's chat.
- Indexes for common ownership/history lookups and pgvector cosine similarity search.
- A programmatic migration runner in `index.ts`.

## Requirements

- PostgreSQL 17 with the `pgvector` extension available. The `pgvector/pgvector:pg17` Docker image is a convenient option.
- Node.js 22.12 or newer for current `node-pg-migrate` releases.
- Dependencies in the backend project:

```bash
npm install pg pgvector dotenv node-pg-migrate
npm install -D @types/pg typescript tsx @types/node
```

## Install the database

From the backend project root, configure `.env`:

```env
DATABASE_URL=postgresql://postgres:postgres123@localhost:5432/pdf_chat_db
```

Example Docker Compose service:

```yaml
services:
  postgres:
    image: pgvector/pgvector:pg17
    container_name: pdf-chat-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres123
      POSTGRES_DB: pdf_chat_db
    ports:
      - "5432:5432"
    volumes:
      - postgres_data:/var/lib/postgresql/data

volumes:
  postgres_data:
```

Start PostgreSQL:

```bash
docker compose up -d postgres
```

## Add the folder to the project

Copy this folder to `src/database`:

```text
src/
  database/
    migrations/
    seeds/
    index.ts
    README.md
```

## Add package.json scripts

Merge these entries into your existing `scripts` object:

```json
{
  "db:up": "tsx src/database/index.ts up",
  "db:down": "tsx src/database/index.ts down",
  "db:redo": "tsx src/database/index.ts redo",
  "db:create": "node-pg-migrate create"
}
```

Then run migrations:

```bash
npm run db:up
```

Check the `pgmigrations` table to see which migrations have run. Roll back the latest migration with:

```bash
npm run db:down
```

Create a new SQL migration with:

```bash
npm run db:create -- add_document_index -j sql -m src/database/migrations
```

The generated SQL file uses `-- Up Migration` and `-- Down Migration` markers. Do not edit migrations that have already been applied to a shared or production database; create a new migration instead.

## pgvector dimension

`005_create_chunk_embeddings.sql` uses `VECTOR(1536)` as an example dimension. It **must** match the output dimension of the embedding model selected by your application. If you select a model with a different dimension, update the migration before the first deployment. For applications that need multiple embedding dimensions at the same time, use separate embedding tables or another explicit dimension-partitioning design rather than mixing incompatible vectors in one HNSW index.

## Retrieval query notes

Filter by the authenticated `user_id`, the current chat's attached document versions, and the chosen embedding model. Never trust a `user_id` sent by the browser; derive it from the authenticated session/token. The application must check that each attached document is ready before retrieval.

The HNSW index uses cosine distance (`<=>`). Approximate index filtering can return fewer rows when filters are selective; evaluate pgvector iterative scans or partitioning once you have realistic data volumes.

## Seeds

No default user is inserted. User rows should be created through the authentication flow because `password_hash` must contain a real password hash. See `seeds/README.md`.
