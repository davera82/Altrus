import { drizzle } from "drizzle-orm/node-postgres";
import { eq, and, gte, lte, desc, sql, isNull } from "drizzle-orm";
import pg from "pg";
import {
  type User,
  type InsertUser,
  type Portfolio,
  type InsertPortfolio,
  type PortfolioHolding,
  type InsertHolding,
  type PortfolioTransaction,
  type InsertTransaction,
  users,
  portfolios,
  portfolioHoldings,
  portfolioTransactions,
} from "@shared/schema";

const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
});
const db = drizzle(pool);

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  getUserByVerificationToken(token: string): Promise<User | undefined>;
  getUserByResetToken(token: string): Promise<User | undefined>;
  createUser(user: InsertUser & { password: string }): Promise<User>;
  updateUser(id: string, data: Partial<Record<string, any>>): Promise<User | undefined>;
  updateUserSubscription(id: string, tier: string, revenuecatId?: string): Promise<User | undefined>;
  deleteUser(id: string): Promise<boolean>;
  getPortfolios(userId?: string): Promise<Portfolio[]>;
  getPortfolio(id: string): Promise<Portfolio | undefined>;
  createPortfolio(p: InsertPortfolio & { userId?: string }): Promise<Portfolio>;
  updatePortfolio(id: string, data: Partial<InsertPortfolio>): Promise<Portfolio | undefined>;
  deletePortfolio(id: string): Promise<boolean>;
  deleteAllPortfolios(userId?: string): Promise<number>;
  countPortfolios(userId: string): Promise<number>;
  getHoldings(portfolioId: string): Promise<PortfolioHolding[]>;
  getHolding(id: string): Promise<PortfolioHolding | undefined>;
  addHolding(h: InsertHolding): Promise<PortfolioHolding>;
  updateHoldingAmount(id: string, currentAmount: string): Promise<PortfolioHolding | undefined>;
  removeHolding(id: string): Promise<boolean>;
  addTransaction(t: InsertTransaction): Promise<PortfolioTransaction>;
  getTransactions(portfolioId: string, fromDate?: string, toDate?: string): Promise<PortfolioTransaction[]>;
}

class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email.toLowerCase()));
    return user;
  }

  async getUserByVerificationToken(token: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.verificationToken, token));
    return user;
  }

  async getUserByResetToken(token: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.resetToken, token));
    return user;
  }

  async createUser(insertUser: InsertUser & { password: string }): Promise<User> {
    const [user] = await db.insert(users).values({
      email: insertUser.email.toLowerCase(),
      password: insertUser.password,
    }).returning();
    return user;
  }

  async updateUser(id: string, data: Partial<Record<string, any>>): Promise<User | undefined> {
    const [updated] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return updated;
  }

  async updateUserSubscription(id: string, tier: string, revenuecatId?: string): Promise<User | undefined> {
    const data: any = { subscriptionTier: tier };
    if (revenuecatId) data.revenuecatId = revenuecatId;
    const [updated] = await db.update(users).set(data).where(eq(users.id, id)).returning();
    return updated;
  }

  async deleteUser(id: string): Promise<boolean> {
    const result = await db.delete(users).where(eq(users.id, id)).returning();
    return result.length > 0;
  }

  async getPortfolios(userId?: string): Promise<Portfolio[]> {
    if (userId) {
      return db.select().from(portfolios).where(eq(portfolios.userId, userId)).orderBy(portfolios.createdAt);
    }
    return db.select().from(portfolios).orderBy(portfolios.createdAt);
  }

  async getPortfolio(id: string): Promise<Portfolio | undefined> {
    const [p] = await db.select().from(portfolios).where(eq(portfolios.id, id));
    return p;
  }

  async createPortfolio(p: InsertPortfolio & { userId?: string }): Promise<Portfolio> {
    const [created] = await db.insert(portfolios).values(p).returning();
    return created;
  }

  async updatePortfolio(id: string, data: Partial<InsertPortfolio>): Promise<Portfolio | undefined> {
    const [updated] = await db
      .update(portfolios)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(portfolios.id, id))
      .returning();
    return updated;
  }

  async deletePortfolio(id: string): Promise<boolean> {
    const result = await db.delete(portfolios).where(eq(portfolios.id, id)).returning();
    return result.length > 0;
  }

  async deleteAllPortfolios(userId?: string): Promise<number> {
    if (userId) {
      const result = await db.delete(portfolios).where(eq(portfolios.userId, userId)).returning();
      return result.length;
    }
    const result = await db.delete(portfolios).returning();
    return result.length;
  }

  async countPortfolios(userId: string): Promise<number> {
    const result = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(portfolios)
      .where(eq(portfolios.userId, userId));
    return result[0]?.count ?? 0;
  }

  async getHoldings(portfolioId: string): Promise<PortfolioHolding[]> {
    return db.select().from(portfolioHoldings).where(eq(portfolioHoldings.portfolioId, portfolioId));
  }

  async getHolding(id: string): Promise<PortfolioHolding | undefined> {
    const [h] = await db.select().from(portfolioHoldings).where(eq(portfolioHoldings.id, id));
    return h;
  }

  async addHolding(h: InsertHolding): Promise<PortfolioHolding> {
    const [created] = await db.insert(portfolioHoldings).values({
      ...h,
      currentAmount: h.amountInvested,
    }).returning();
    return created;
  }

  async updateHoldingAmount(id: string, currentAmount: string): Promise<PortfolioHolding | undefined> {
    const [updated] = await db
      .update(portfolioHoldings)
      .set({ currentAmount })
      .where(eq(portfolioHoldings.id, id))
      .returning();
    return updated;
  }

  async removeHolding(id: string): Promise<boolean> {
    const result = await db.delete(portfolioHoldings).where(eq(portfolioHoldings.id, id)).returning();
    return result.length > 0;
  }

  async addTransaction(t: InsertTransaction): Promise<PortfolioTransaction> {
    const [created] = await db.insert(portfolioTransactions).values(t).returning();
    return created;
  }

  async getTransactions(portfolioId: string, fromDate?: string, toDate?: string): Promise<PortfolioTransaction[]> {
    const conditions = [eq(portfolioTransactions.portfolioId, portfolioId)];
    if (fromDate) conditions.push(gte(portfolioTransactions.date, fromDate));
    if (toDate) conditions.push(lte(portfolioTransactions.date, toDate));
    return db
      .select()
      .from(portfolioTransactions)
      .where(and(...conditions))
      .orderBy(desc(portfolioTransactions.date));
  }
}

export const storage = new DatabaseStorage();
