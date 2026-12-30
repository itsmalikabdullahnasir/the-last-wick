import { index, integer, pgTable, primaryKey, smallint, text, timestamp, uuid } from 'drizzle-orm/pg-core';

/** A guest keeper. Created the first time one of their runs is saved. */
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),
  name: text('name').notNull(),
  runs: integer('runs').notNull().default(0),
  wins: integer('wins').notNull().default(0),
  forest: integer('forest').notNull().default(0),
  library: integer('library').notNull().default(0),
  mountain: integer('mountain').notNull().default(0),
  carnival: integer('carnival').notNull().default(0),
  cellar: integer('cellar').notNull().default(0),
  memories: integer('memories').notNull().default(0),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  seenAt: timestamp('seen_at', { withTimezone: true }).notNull().defaultNow(),
});
export const runs = pgTable(
  'runs',
  {
    id: uuid('id').primaryKey(),
    region: text('region').notNull(),
    seed: integer('seed').notNull(),
    won: smallint('won').notNull(),
    seconds: integer('seconds').notNull(),
    memories: smallint('memories').notNull(),
    solved: smallint('solved').notNull(),
    score: integer('score').notNull(),
    team: smallint('team').notNull(),
    endedAt: timestamp('ended_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('runs_board').on(t.region, t.score.desc())],
);
export const runPlayers = pgTable(
  'run_players',
  {
    runId: uuid('run_id').notNull().references(() => runs.id, { onDelete: 'cascade' }),
    slot: smallint('slot').notNull(),
    guest: uuid('guest').notNull().references(() => profiles.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    role: text('role').notNull(),
  },
  (t) => [primaryKey({ columns: [t.runId, t.slot] }), index('run_players_guest').on(t.guest)],
);
