import { randomBytes } from 'node:crypto';
import { getDatabase } from '@netlify/database';
import bcrypt from 'bcryptjs';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/netlify-db';
import { dashboardState } from '../../db/schema.ts';
import db from '../../data/database.js';
import seed from '../../data/prithvi_db.json' with { type: 'json' };

const stateId = 1;
const isDashboard = eq(dashboardState.id, stateId);
let client;

function database() {
  return client ??= drizzle({ client: getDatabase() });
}

function initialSnapshot() {
  const snapshot = Object.fromEntries(Object.keys(seed).map(key => [key, []]));
  for (const key of ['categories', 'products', 'founder_profiles', 'schools', 'teams', 'site_content', 'settings']) {
    snapshot[key] = structuredClone(seed[key]);
  }
  snapshot.settings.demo_mode = false;

  const password = process.env.PRITHVI_ADMIN_PASSWORD;
  if (password && (password.length < 16 || Buffer.byteLength(password) > 72)) {
    throw new Error('The bootstrap administrator password must be at least 16 characters and at most 72 bytes.');
  }
  if (password) {
    const owner = seed.users.find(user => user.id === 'usr-admin-yash');
    snapshot.users.push({
      ...owner,
      password_hash: bcrypt.hashSync(password, 12),
      must_change_password: false,
    });
  }
  return snapshot;
}

let ready;
function initialize() {
  return ready ??= (async () => {
    const [existing] = await database().select({ id: dashboardState.id }).from(dashboardState).where(isDashboard);
    if (existing) return;
    await database().insert(dashboardState).values({
      id: stateId,
      snapshot: initialSnapshot(),
      signingKey: randomBytes(32).toString('hex'),
    }).onConflictDoNothing();
  })().catch(error => {
    ready = undefined;
    throw error;
  });
}

export async function useDatabase(req, res, next) {
  await initialize();

  if (req.method === 'GET' || req.method === 'HEAD') {
    const [state] = await database().select().from(dashboardState).where(isDashboard);
    if (!res.destroyed) db.withSnapshot(state, next);
    return;
  }

  const end = res.end;
  let onClose;
  try {
    const response = await database().transaction(async transaction => {
      const [state] = await transaction.select().from(dashboardState).where(isDashboard).for('update');
      if (res.destroyed) return;

      const args = await new Promise((resolve, reject) => {
        onClose = () => reject(new Error('Request closed before completing.'));
        res.once('close', onClose);
        res.end = (...args) => {
          resolve(args);
          return res;
        };
        db.withSnapshot(state, next);
      });

      if (state.dirty && res.statusCode < 500) {
        await transaction.update(dashboardState).set({ snapshot: state.snapshot }).where(isDashboard);
      }
      return args;
    });

    res.end = end;
    if (response && !res.destroyed) end.apply(res, response);
  } catch (error) {
    res.end = end;
    if (!res.destroyed) {
      for (const name of res.getHeaderNames()) res.removeHeader(name);
      throw error;
    }
  } finally {
    if (onClose) res.off('close', onClose);
  }
}
