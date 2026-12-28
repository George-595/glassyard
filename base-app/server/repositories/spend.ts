import type { DbExecutor } from '@glassyard/server/db';

/* SQL for the running totals of paid AI calls, in millionths of a US dollar. */
export function spendRepository(db: DbExecutor) {
  return {
    async total(id: string): Promise<number> {
      const [row] = await db.query<{ spent_micros: number | string }>(
        'SELECT spent_micros FROM spend_totals WHERE id = ?',
        [id],
      );
      return row ? Number(row.spent_micros) : 0;
    },
    /** Adds `micros` only if the total then stays within `max`. False means nothing was added. */
    async addWithin(id: string, micros: number, max: number, at: Date): Promise<boolean> {
      const insert = 'INSERT INTO spend_totals (id, spent_micros, updated_at) VALUES (?, 0, ?)';
      await db.execute(
        db.driver === 'mysql'
          ? `${insert} ON DUPLICATE KEY UPDATE id = id`
          : `${insert} ON CONFLICT (id) DO NOTHING`,
        [id, at],
      );
      const r = await db.execute(
        'UPDATE spend_totals SET spent_micros = spent_micros + ?, updated_at = ? WHERE id = ? AND spent_micros <= ?',
        [micros, at, id, max - micros],
      );
      return r.rowsAffected > 0;
    },
    /** Moves the total by `micros`, up or down, whatever the limit: the true cost is known now. */
    async adjust(id: string, micros: number, at: Date): Promise<void> {
      await db.execute(
        'UPDATE spend_totals SET spent_micros = spent_micros + ?, updated_at = ? WHERE id = ?',
        [micros, at, id],
      );
    },
  };
}
