import { pgTable, text, timestamp, boolean, integer, uuid, jsonb, primaryKey } from 'drizzle-orm/pg-core';
import { users } from './auth.js';
import { merchants } from './merchants.js';

export const merchantOwners = pgTable(
  'merchant_owners',
  {
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
    role: text('role').notNull().default('owner'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.userId, t.merchantId] }),
  }),
);

// Team access: an owner invites a teammate by email. The invite is claimed the
// first time someone signs in with that (verified) email — see
// getDashboardSession — which turns it into a merchant_owners row.
export const merchantInvites = pgTable(
  'merchant_invites',
  {
    merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
    email: text('email').notNull(),
    role: text('role').notNull().default('member'),
    invitedBy: text('invited_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    acceptedAt: timestamp('accepted_at', { withTimezone: true }),
  },
  (t) => ({
    pk: primaryKey({ columns: [t.merchantId, t.email] }),
  }),
);

export const brandKbDocuments = pgTable('brand_kb_documents', {
  id: uuid('id').primaryKey().defaultRandom(),
  merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
  filename: text('filename').notNull(),
  mimeType: text('mime_type').notNull(),
  sizeBytes: integer('size_bytes').notNull(),
  storageUrl: text('storage_url').notNull(),
  status: text('status').notNull().default('uploaded'),
  enabled: boolean('enabled').notNull().default(true),
  errorMessage: text('error_message'),
  // The extracted plain text of the document. Populated at ingest and shown in
  // the dashboard editor; editing it and saving re-ingests (re-chunks) from this
  // text, so it becomes the source of truth once set.
  extractedText: text('extracted_text'),
  uploadedAt: timestamp('uploaded_at', { withTimezone: true }).notNull().defaultNow(),
  readyAt: timestamp('ready_at', { withTimezone: true }),
});

export const brandKbChunks = pgTable('brand_kb_chunks', {
  id: uuid('id').primaryKey().defaultRandom(),
  documentId: uuid('document_id').notNull().references(() => brandKbDocuments.id, { onDelete: 'cascade' }),
  merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
  chunkIndex: integer('chunk_index').notNull(),
  text: text('text').notNull(),
  tokenCount: integer('token_count').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const alerts = pgTable('alerts', {
  id: uuid('id').primaryKey().defaultRandom(),
  merchantId: text('merchant_id').notNull().references(() => merchants.id, { onDelete: 'cascade' }),
  kind: text('kind').notNull(),
  severity: text('severity').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  acknowledgedAt: timestamp('acknowledged_at', { withTimezone: true }),
  resolvedAt: timestamp('resolved_at', { withTimezone: true }),
});

export const stripeEvents = pgTable('stripe_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  payload: jsonb('payload'),
});

export const razorpayEvents = pgTable('razorpay_events', {
  id: text('id').primaryKey(),
  type: text('type').notNull(),
  // Resolved merchant for this event when known (subscription/customer/notes).
  // Lets the dashboard show a per-merchant transaction history. Nullable:
  // pre-linkage rows + events we can't attribute stay null.
  merchantId: text('merchant_id'),
  receivedAt: timestamp('received_at', { withTimezone: true }).notNull().defaultNow(),
  processedAt: timestamp('processed_at', { withTimezone: true }),
  payload: jsonb('payload'),
});

export type MerchantOwner = typeof merchantOwners.$inferSelect;
export type MerchantInvite = typeof merchantInvites.$inferSelect;
export type BrandKbDocument = typeof brandKbDocuments.$inferSelect;
export type BrandKbChunk = typeof brandKbChunks.$inferSelect;
export type Alert = typeof alerts.$inferSelect;
export type AlertKind = 'override_failing' | 'smoke_failing' | 'catalog_drift' | 'margin_breach' | 'payment_failed';
export type AlertSeverity = 'info' | 'warning' | 'critical';
export type StripeEvent = typeof stripeEvents.$inferSelect;
export type RazorpayEvent = typeof razorpayEvents.$inferSelect;
