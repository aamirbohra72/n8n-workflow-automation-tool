CREATE INDEX IF NOT EXISTS "vector_memories_embedding_hnsw_idx" ON "vector_memories" USING hnsw ("embedding" vector_cosine_ops);
