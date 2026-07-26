import { cosineDistance, desc, eq, sql } from "drizzle-orm";
import type { Database } from "./client.js";
import { vectorMemories } from "./schema.js";

export type StoredMemory = {
  id: string;
  collection: string;
  content: string;
  metadata: Record<string, unknown> | null;
  createdAt: Date;
};

export type QueriedMemory = StoredMemory & {
  score: number;
};

export async function storeVectorMemory(
  db: Database,
  args: {
    collection: string;
    content: string;
    embedding: number[];
    metadata?: Record<string, unknown>;
    userId?: string;
  },
): Promise<StoredMemory> {
  const [row] = await db
    .insert(vectorMemories)
    .values({
      collection: args.collection,
      content: args.content,
      embedding: args.embedding,
      metadata: args.metadata ?? {},
      userId: args.userId,
    })
    .returning({
      id: vectorMemories.id,
      collection: vectorMemories.collection,
      content: vectorMemories.content,
      metadata: vectorMemories.metadata,
      createdAt: vectorMemories.createdAt,
    });

  if (!row) {
    throw new Error("Failed to store vector memory");
  }

  return {
    ...row,
    metadata: (row.metadata as Record<string, unknown> | null) ?? {},
  };
}

/**
 * Cosine similarity search (pgvector `<=>` distance → score = 1 - distance).
 */
export async function queryVectorMemories(
  db: Database,
  args: {
    collection: string;
    embedding: number[];
    topK?: number;
  },
): Promise<QueriedMemory[]> {
  const topK = args.topK ?? 5;
  const distance = cosineDistance(vectorMemories.embedding, args.embedding);
  const similarity = sql<number>`1 - (${distance})`;

  const rows = await db
    .select({
      id: vectorMemories.id,
      collection: vectorMemories.collection,
      content: vectorMemories.content,
      metadata: vectorMemories.metadata,
      createdAt: vectorMemories.createdAt,
      score: similarity,
    })
    .from(vectorMemories)
    .where(eq(vectorMemories.collection, args.collection))
    .orderBy(desc(similarity))
    .limit(topK);

  return rows.map((row) => ({
    id: row.id,
    collection: row.collection,
    content: row.content,
    metadata: (row.metadata as Record<string, unknown> | null) ?? {},
    createdAt: row.createdAt,
    score: Number(row.score),
  }));
}
