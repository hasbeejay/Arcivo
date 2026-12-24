import { Injectable, Logger, OnModuleInit, OnModuleDestroy } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
      if (this.usesSupabase()) {
        // Validate the actual API connection, schema, and search extension without reading any user data.
        const [result] = await this.$queryRaw<{ schema: string }[]>`
          SELECT current_schema() AS schema, similarity('arcivo', 'arcivo')`;
        await this.$queryRaw`SELECT id FROM users LIMIT 0`;
        await this.$queryRaw`SELECT trail FROM resources LIMIT 0`;
        await this.$queryRaw`SELECT id FROM notes LIMIT 0`;
        if (result?.schema !== 'arcivo') throw new Error('Unexpected database schema.');
        this.logger.log('Connected to Supabase PostgreSQL (arcivo schema).');
      } else {
        this.logger.log('Connected to PostgreSQL database.');
      }
    } catch (error) {
      if (this.usesSupabase()) {
        throw new Error('Supabase startup check failed. Check the connection and apply Arcivo migrations.');
      }
      this.logger.warn(
        `PostgreSQL not connected on boot (${(error as Error).message}). Ensure Docker or local PostgreSQL is running (e.g., 'docker compose up -d').`,
      );
    }
  }

  private usesSupabase() {
    const url = process.env.DATABASE_URL;
    return !!url && new URL(url).hostname.endsWith('.pooler.supabase.com');
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
