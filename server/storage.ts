import { drizzle } from "drizzle-orm/node-postgres";
import { eq, and, gte, lte, desc } from "drizzle-orm";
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
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  getPortfolios(): Promise<Portfolio[]>;
  getPortfolio(id: string): Promise<Portfolio | undefined>;
  createPortfolio(p: InsertPortfolio): Promise<Portfolio>;
  updatePortfolio(id: string, data: Partial<InsertPortfolio>): Promise<Portfolio | undefined>;
  deletePortfolio(id: string): Promise<boolean>;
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

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const [user] = await db.insert(users).values(insertUser).returning();
    return user;
  }

  async getPortfolios(): Promise<Portfolio[]> {
    return db.select().from(portfolios).orderBy(portfolios.createdAt);
  }

  async getPortfolio(id: string): Promise<Portfolio | undefined> {
    const [p] = await db.select().from(portfolios).where(eq(portfolios.id, id));
    return p;
  }

  async createPortfolio(p: InsertPortfolio): Promise<Portfolio> {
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
