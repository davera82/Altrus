import { sql } from "drizzle-orm";
import { pgTable, text, varchar, timestamp, decimal, integer, date, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const users = pgTable("users", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  email: text("email").notNull().unique(),
  password: text("password").notNull(),
  subscriptionTier: text("subscription_tier").default("basico").notNull(),
  revenuecatId: text("revenuecat_id"),
  emailVerified: boolean("email_verified").default(false).notNull(),
  verificationToken: text("verification_token"),
  verificationTokenExpires: timestamp("verification_token_expires"),
  resetToken: text("reset_token"),
  resetTokenExpires: timestamp("reset_token_expires"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const portfolios = pgTable("portfolios", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  userId: varchar("user_id").references(() => users.id, { onDelete: "cascade" }),
  name: text("name").notNull(),
  description: text("description"),
  inceptionDate: date("inception_date"),
  currency: text("currency").default("CLP").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
});

export const portfolioHoldings = pgTable("portfolio_holdings", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  portfolioId: varchar("portfolio_id").notNull().references(() => portfolios.id, { onDelete: "cascade" }),
  foRun: integer("fo_run").notNull(),
  serie: text("serie").notNull(),
  purchaseDate: date("purchase_date").notNull(),
  amountInvested: decimal("amount_invested", { precision: 18, scale: 2 }).notNull(),
  currentAmount: decimal("current_amount", { precision: 18, scale: 2 }),
  units: decimal("units", { precision: 18, scale: 6 }),
  valorCuota: decimal("valor_cuota", { precision: 18, scale: 6 }),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const portfolioTransactions = pgTable("portfolio_transactions", {
  id: varchar("id")
    .primaryKey()
    .default(sql`gen_random_uuid()`),
  portfolioId: varchar("portfolio_id").notNull().references(() => portfolios.id, { onDelete: "cascade" }),
  holdingId: varchar("holding_id").references(() => portfolioHoldings.id, { onDelete: "set null" }),
  type: text("type").notNull(),
  foRun: integer("fo_run").notNull(),
  serie: text("serie").notNull(),
  date: date("date").notNull(),
  amount: decimal("amount", { precision: 18, scale: 2 }).notNull(),
  units: decimal("units", { precision: 18, scale: 6 }),
  valorCuota: decimal("valor_cuota", { precision: 18, scale: 6 }),
  currency: text("currency"),
  exchangeRate: decimal("exchange_rate", { precision: 12, scale: 4 }),
  notes: text("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export const insertUserSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
});

export const insertPortfolioSchema = createInsertSchema(portfolios).pick({
  name: true,
  description: true,
  inceptionDate: true,
  currency: true,
});

export const insertHoldingSchema = createInsertSchema(portfolioHoldings).pick({
  portfolioId: true,
  foRun: true,
  serie: true,
  purchaseDate: true,
  amountInvested: true,
  units: true,
  valorCuota: true,
  notes: true,
});

export const insertTransactionSchema = createInsertSchema(portfolioTransactions).pick({
  portfolioId: true,
  holdingId: true,
  type: true,
  foRun: true,
  serie: true,
  date: true,
  amount: true,
  units: true,
  valorCuota: true,
  currency: true,
  exchangeRate: true,
  notes: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
export type Portfolio = typeof portfolios.$inferSelect;
export type InsertPortfolio = z.infer<typeof insertPortfolioSchema>;
export type PortfolioHolding = typeof portfolioHoldings.$inferSelect;
export type InsertHolding = z.infer<typeof insertHoldingSchema>;
export type PortfolioTransaction = typeof portfolioTransactions.$inferSelect;
export type InsertTransaction = z.infer<typeof insertTransactionSchema>;
