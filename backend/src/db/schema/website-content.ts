/**
 * Drizzle Schema: Tabela legada website_content (Fase 3 - Migração de Hotéis)
 */

import { integer, jsonb, pgTable, serial, text, timestamp, varchar } from 'drizzle-orm/pg-core';

export const websiteContent = pgTable('website_content', {
  id: serial('id').primaryKey(),
  contentId: varchar('content_id', { length: 255 }),
  pageType: varchar('page_type', { length: 50 }).notNull().default('hotels'),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'),
  images: jsonb('images'),
  metadata: jsonb('metadata'),
  status: varchar('status', { length: 50 }).default('active'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export type WebsiteContent = typeof websiteContent.$inferSelect;
export type NovoWebsiteContent = typeof websiteContent.$inferInsert;
