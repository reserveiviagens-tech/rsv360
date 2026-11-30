import {
  pgTable,
  serial,
  integer,
  varchar,
  text,
  numeric,
  timestamp,
  date,
  index,
} from 'drizzle-orm/pg-core';
import { relations } from 'drizzle-orm';
import { empreendimentos } from './empreendimentos';
import { acomodacoes } from './acomodacoes';

export const auctions = pgTable(
  'auctions',
  {
    id: serial('id').primaryKey(),
    enterpriseId: integer('enterprise_id').references(() => empreendimentos.id),
    propertyId: integer('property_id'),
    accommodationId: integer('accommodation_id'),
    acomodacaoId: integer('acomodacao_id').references(() => acomodacoes.id),
    title: varchar('title', { length: 255 }).notNull(),
    description: text('description'),
    startPrice: numeric('start_price', { precision: 10, scale: 2 }).notNull(),
    currentPrice: numeric('current_price', { precision: 10, scale: 2 }).notNull(),
    minIncrement: numeric('min_increment', { precision: 10, scale: 2 }).default('10.00').notNull(),
    reservePrice: numeric('reserve_price', { precision: 10, scale: 2 }),
    startDate: timestamp('start_date', { mode: 'date' }).notNull(),
    endDate: timestamp('end_date', { mode: 'date' }).notNull(),
    status: varchar('status', { length: 50 }).default('scheduled').notNull(),
    winnerId: integer('winner_id'),
    winnerBidId: integer('winner_bid_id'),
    latitude: numeric('latitude', { precision: 10, scale: 7 }),
    longitude: numeric('longitude', { precision: 10, scale: 7 }),
    imageUrl: text('image_url'),
    stayCheckIn: date('stay_check_in'),
    stayCheckOut: date('stay_check_out'),
    bookingId: integer('booking_id'),
    settlementStatus: varchar('settlement_status', { length: 32 }).default('none').notNull(),
    paymentDueAt: timestamp('payment_due_at', { withTimezone: true, mode: 'date' }),
    finalizeJobId: varchar('finalize_job_id', { length: 128 }),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow(),
  },
  (table) => ({
    statusIdx: index('idx_auctions_status').on(table.status),
    startDateIdx: index('idx_auctions_start_date').on(table.startDate),
    endDateIdx: index('idx_auctions_end_date').on(table.endDate),
    enterpriseIdIdx: index('idx_auctions_enterprise_id').on(table.enterpriseId),
    settlementStatusIdx: index('idx_auctions_settlement_status').on(table.settlementStatus),
    statusEndDateIdx: index('idx_auctions_status_end_date').on(table.status, table.endDate),
    paymentDueIdx: index('idx_auctions_payment_due').on(table.settlementStatus, table.paymentDueAt),
    acomodacaoIdIdx: index('idx_auctions_acomodacao_id').on(table.acomodacaoId),
    bookingIdIdx: index('idx_auctions_booking_id').on(table.bookingId),
  }),
);

export const bids = pgTable(
  'bids',
  {
    id: serial('id').primaryKey(),
    auctionId: integer('auction_id')
      .notNull()
      .references(() => auctions.id, { onDelete: 'cascade' }),
    customerId: integer('customer_id').notNull(),
    amount: numeric('amount', { precision: 10, scale: 2 }).notNull(),
    status: varchar('status', { length: 50 }).default('pending').notNull(),
    createdAt: timestamp('created_at', { mode: 'date' }).defaultNow(),
    updatedAt: timestamp('updated_at', { mode: 'date' }).defaultNow(),
  },
  (table) => ({
    auctionIdIdx: index('idx_bids_auction_id').on(table.auctionId),
    customerIdIdx: index('idx_bids_customer_id').on(table.customerId),
    createdAtIdx: index('idx_bids_created_at').on(table.createdAt),
  }),
);

export const auctionsRelations = relations(auctions, ({ one, many }) => ({
  enterprise: one(empreendimentos, {
    fields: [auctions.enterpriseId],
    references: [empreendimentos.id],
  }),
  acomodacao: one(acomodacoes, {
    fields: [auctions.acomodacaoId],
    references: [acomodacoes.id],
  }),
  bids: many(bids),
}));

export const bidsRelations = relations(bids, ({ one }) => ({
  auction: one(auctions, {
    fields: [bids.auctionId],
    references: [auctions.id],
  }),
}));

export type Auction = typeof auctions.$inferSelect;
export type NewAuction = typeof auctions.$inferInsert;
export type Bid = typeof bids.$inferSelect;
export type NewBid = typeof bids.$inferInsert;
