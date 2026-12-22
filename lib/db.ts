import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient, type Client, type Transaction } from '@libsql/client';
import { planAssignments, remainingCapacity } from './assignment';
import type { Agent, AgentView, NewRequest, RunSummary, UnassignedReason, WorkRequest } from './types';
import seed from '../data/seed.json';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS agents (
    id TEXT PRIMARY KEY, name TEXT NOT NULL, skills TEXT NOT NULL,
    capacity INTEGER NOT NULL CHECK (capacity >= 0));
  CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY, title TEXT NOT NULL,
    priority INTEGER NOT NULL CHECK (priority BETWEEN 1 AND 3),
    skill TEXT NOT NULL,
    effortPoints INTEGER NOT NULL CHECK (effortPoints BETWEEN 1 AND 5),
    createdAt TEXT NOT NULL,
    assignedAgentId TEXT REFERENCES agents(id),
    unassignedReason TEXT);
`;
const INSERT = `INSERT OR IGNORE INTO requests (id, title, priority, skill, effortPoints, createdAt)
                VALUES (?, ?, ?, ?, ?, ?)`;
const values = (r: NewRequest & { id: string; createdAt: string }) => [r.id, r.title, r.priority, r.skill, r.effortPoints, r.createdAt];

const readAgents = async (db: Client | Transaction): Promise<Agent[]> =>
  (await db.execute('SELECT * FROM agents ORDER BY id')).rows
    .map((a) => ({ ...a, skills: JSON.parse(a.skills as string) }) as unknown as Agent);
const readRequests = async (db: Client | Transaction): Promise<WorkRequest[]> =>
  (await db.execute('SELECT * FROM requests ORDER BY priority, createdAt, length(id), id')).rows
    .map((r) => ({ ...r }) as unknown as WorkRequest);

/** location: a local file path, or a libsql:// URL for a hosted Turso database. */
export function openStore(location: string, authToken?: string) {
  const url = location.startsWith('libsql://') ? location : pathToFileURL(location).href;
  const client = createClient({ url, authToken });

  async function init() {
    await client.executeMultiple(SCHEMA);
    // One atomic batch; OR IGNORE keeps it safe when two serverless instances start together.
    const { rows } = await client.execute('SELECT COUNT(*) AS n FROM agents');
    if (rows[0].n) return;
    await client.batch([
      ...seed.agents.map((a) => ({
        sql: 'INSERT OR IGNORE INTO agents VALUES (?, ?, ?, ?)',
        args: [a.id, a.name, JSON.stringify(a.skills), a.capacity],
      })),
      ...seed.requests.map((r) => ({ sql: INSERT, args: values(r as NewRequest & { id: string; createdAt: string }) })),
    ], 'write');
  }

  let ready: Promise<void> | undefined;
  const connect = () => (ready ??= init().catch((error) => { ready = undefined; throw error; }));

  // Writes queue up inside this process; the database transaction protects across instances.
  let queue: Promise<unknown> = Promise.resolve();
  const transaction = <T>(work: (tx: Transaction) => Promise<T>): Promise<T> => {
    const run = queue.then(async () => {
      await connect();
      const tx = await client.transaction('write');
      try {
        const result = await work(tx);
        await tx.commit();
        return result;
      } finally {
        tx.close(); // rolls back if not committed
      }
    });
    queue = run.catch(() => {});
    return run;
  };

  return {
    async listRequests() {
      await connect();
      return readRequests(client);
    },
    async listAgents(): Promise<AgentView[]> {
      await connect();
      const [list, all] = [await readAgents(client), await readRequests(client)];
      const left = remainingCapacity(list, all);
      return list.map((a) => ({
        ...a,
        remainingCapacity: left.get(a.id),
        assignedRequestIds: all.filter((r) => r.assignedAgentId === a.id).map((r) => r.id),
      }));
    },
    createRequest: (input: NewRequest) =>
      transaction(async (tx): Promise<WorkRequest> => {
        const { rows } = await tx.execute('SELECT MAX(CAST(substr(id, 2) AS INTEGER)) AS n FROM requests');
        const created = { id: `R${((rows[0].n as number | null) ?? 100) + 1}`, ...input, createdAt: new Date().toISOString() };
        await tx.execute({ sql: INSERT, args: values(created) });
        return { ...created, assignedAgentId: null, unassignedReason: null };
      }),
    runAssignment: () =>
      transaction(async (tx): Promise<RunSummary> => {
        const plan = planAssignments(await readAgents(tx), await readRequests(tx));
        for (const d of plan) {
          await tx.execute({
            sql: 'UPDATE requests SET assignedAgentId = ?, unassignedReason = ? WHERE id = ?',
            args: [d.assignedAgentId, d.unassignedReason, d.id],
          });
        }
        const unassigned = plan.filter((d) => !d.assignedAgentId)
          .map((d) => ({ id: d.id, reason: d.unassignedReason as UnassignedReason }));
        return {
          assignedCount: plan.length - unassigned.length,
          unassignedIds: unassigned.map((u) => u.id),
          unassigned,
        };
      }),
    close: () => client.close(),
  };
}

let store: ReturnType<typeof openStore> | undefined;

/** One store per server process. Local SQLite file unless Turso is configured. */
export function getStore() {
  const { TURSO_DATABASE_URL, TURSO_AUTH_TOKEN, DB_FILE, VERCEL } = process.env;
  if (VERCEL && !TURSO_DATABASE_URL) throw new Error('Set TURSO_DATABASE_URL on Vercel.');
  return (store ??= openStore(
    TURSO_DATABASE_URL || DB_FILE || path.join(process.cwd(), 'data', 'quickops.db'),
    TURSO_AUTH_TOKEN,
  ));
}

/** Lets tests simulate a restart. */
export function closeStore() {
  store?.close();
  store = undefined;
}
