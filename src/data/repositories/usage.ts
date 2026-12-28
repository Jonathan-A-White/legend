// src/data/repositories/usage.ts: how often they used each part of the app (src/tips/usageLog.ts writes it): a row per local day and
// name, with a count. Names are event kinds and 'screen:<route>', never text they typed.
import { localDay } from 'pwa-kit/day';
import { db, type UsageRow } from '../db';

export type { UsageRow };

/** Adds one to today's count for `name`. */
export async function recordUsage(name: string, now = Date.now()): Promise<void> {
  const day = localDay(now);
  const key = `${day}|${name}`;
  await db.transaction('rw', db.usage, async () => {
    const row = await db.usage.get(key);
    await db.usage.put({ key, day, name, count: (row?.count ?? 0) + 1 });
  });
}

export const listUsage = (): Promise<UsageRow[]> => db.usage.toArray();
