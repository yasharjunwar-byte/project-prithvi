import { integer, jsonb, pgTable, text } from 'drizzle-orm/pg-core';

export const dashboardState = pgTable('dashboard_state', {
  id: integer('id').primaryKey(),
  snapshot: jsonb('snapshot').$type<Record<string, unknown>>().notNull(),
  signingKey: text('signing_key').notNull(),
});
