import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import pg from "pg";
import {
  type User,
  type InsertUser,
  type Portfolio,
  type InsertPortfolio,
  type PortfolioHolding,
  type InsertHolding,
  users,
  portfolios,
  portfolioHoldings,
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
  addHolding(h: InsertHolding): Promise<PortfolioHolding>;
  removeHolding(id: string): Promise<boolean>;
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

  async addHolding(h: InsertHolding): Promise<PortfolioHolding> {
    const [created] = await db.insert(portfolioHoldings).values(h).returning();
    return created;
  }

  async removeHolding(id: string): Promise<boolean> {
    const result = await db.delete(portfolioHoldings).where(eq(portfolioHoldings.id, id)).returning();
    return result.length > 0;
  }
}

export const storage = new DatabaseStorage();
