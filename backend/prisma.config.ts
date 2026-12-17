import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Fallback lets `prisma generate` (postinstall) run before .env exists; migrations still need a real URL.
  datasource: { url: process.env.DATABASE_URL ?? 'postgresql://localhost:5432/boardgame' },
});
