import 'server-only';
import { neon } from '@neondatabase/serverless';
import { drizzle } from 'drizzle-orm/neon-http';
import * as schema from './schema';

let made: ReturnType<typeof make> | null = null;
function make() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  return drizzle(neon(url), { schema });
}
export const db = () => (made ??= make());
export function secret(): string {
  const s = process.env.SHARED_SECRET;
  if (!s) throw new Error('SHARED_SECRET is not set');
  return s;
}
