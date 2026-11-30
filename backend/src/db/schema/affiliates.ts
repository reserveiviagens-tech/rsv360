/**
 * Drizzle Schema: Sistema de Afiliados (Issue #34)
 * Mapeia as tabelas criadas pela migration 008_create_affiliates_tables.sql
 */

import {
  boolean,
  date,
  integer,
  jsonb,
  numeric,
  pgTable,
  serial,
  text,
  timestamp,
  varchar,
} from 'drizzle-orm/pg-core';
import { users } from './existing';
import { empreendimentos } from './empreendimentos';

export const affiliates = pgTable('affiliates', {
  id: serial('id').primaryKey(),
  userId: integer('user_id').references(() => users.id, { onDelete: 'set null' }),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  phone: varchar('phone', { length: 50 }),
  companyName: varchar('company_name', { length: 255 }),
  taxId: varchar('tax_id', { length: 50 }),
  commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }).default('20.00'),
  referralCode: varchar('referral_code', { length: 50 }).notNull().unique(),
  status: varchar('status', { length: 50 }).default('active'),
  totalReferrals: integer('total_referrals').default(0),
  totalCommission: numeric('total_commission', { precision: 10, scale: 2 }).default('0'),
  totalPaid: numeric('total_paid', { precision: 10, scale: 2 }).default('0'),
  paymentMethod: varchar('payment_method', { length: 50 }),
  paymentDetails: jsonb('payment_details'),
  contractSigned: boolean('contract_signed').default(false),
  contractSignedAt: timestamp('contract_signed_at'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  createdBy: integer('created_by'),
  updatedBy: integer('updated_by'),
});

export const affiliateReferrals = pgTable('affiliate_referrals', {
  id: serial('id').primaryKey(),
  affiliateId: integer('affiliate_id')
    .notNull()
    .references(() => affiliates.id, { onDelete: 'cascade' }),
  enterpriseId: integer('enterprise_id')
    .notNull()
    .references(() => empreendimentos.id, { onDelete: 'cascade' }),
  referralCode: varchar('referral_code', { length: 50 }).notNull(),
  status: varchar('status', { length: 50 }).default('active'),
  startedAt: timestamp('started_at').defaultNow(),
  endedAt: timestamp('ended_at'),
  commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export const affiliatePayouts = pgTable('affiliate_payouts', {
  id: serial('id').primaryKey(),
  affiliateId: integer('affiliate_id')
    .notNull()
    .references(() => affiliates.id, { onDelete: 'cascade' }),
  totalAmount: numeric('total_amount', { precision: 10, scale: 2 }).notNull(),
  commissionIds: jsonb('commission_ids'),
  paymentMethod: varchar('payment_method', { length: 50 }).notNull(),
  paymentDetails: jsonb('payment_details'),
  status: varchar('status', { length: 50 }).default('pending'),
  processedAt: timestamp('processed_at'),
  paidAt: timestamp('paid_at'),
  failureReason: text('failure_reason'),
  transactionId: varchar('transaction_id', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
  createdBy: integer('created_by'),
  updatedBy: integer('updated_by'),
});

export const affiliateCommissions = pgTable('affiliate_commissions', {
  id: serial('id').primaryKey(),
  affiliateId: integer('affiliate_id')
    .notNull()
    .references(() => affiliates.id, { onDelete: 'cascade' }),
  enterpriseId: integer('enterprise_id').references(() => empreendimentos.id, { onDelete: 'set null' }),
  propertyId: integer('property_id'),
  bookingId: integer('booking_id'),
  commissionType: varchar('commission_type', { length: 50 }).default('recurring'),
  commissionRate: numeric('commission_rate', { precision: 5, scale: 2 }).notNull(),
  baseAmount: numeric('base_amount', { precision: 10, scale: 2 }).notNull(),
  commissionAmount: numeric('commission_amount', { precision: 10, scale: 2 }).notNull(),
  periodStart: date('period_start'),
  periodEnd: date('period_end'),
  status: varchar('status', { length: 50 }).default('pending'),
  approvedAt: timestamp('approved_at'),
  approvedBy: integer('approved_by'),
  createdAt: timestamp('created_at').defaultNow(),
  updatedAt: timestamp('updated_at').defaultNow(),
});

export type Affiliate = typeof affiliates.$inferSelect;
export type AffiliateReferral = typeof affiliateReferrals.$inferSelect;
export type AffiliatePayout = typeof affiliatePayouts.$inferSelect;
export type AffiliateCommission = typeof affiliateCommissions.$inferSelect;
