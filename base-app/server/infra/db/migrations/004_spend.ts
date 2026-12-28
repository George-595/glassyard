import type { DbDriver, Migration } from '@glassyard/server/db';
import { dialectFor } from '@glassyard/server/db';

/* What the app has spent on paid AI calls, one running total per purpose (services/spend.ts), in
   millionths of a US dollar. A row, not a sum over a log: one UPDATE can then add to it and hold
   the limit, however many calls arrive at once. */
export const migration004: Migration = {
  id: '004_spend',
  up: (driver: DbDriver) => {
    const d = dialectFor(driver);
    return [
      `CREATE TABLE spend_totals (
        id VARCHAR(40) NOT NULL,
        spent_micros ${d.bigint} NOT NULL,
        updated_at ${d.timestamp} NOT NULL,
        CONSTRAINT pk_spend_totals PRIMARY KEY (id),
        CONSTRAINT ck_spend_totals_spent_micros CHECK (spent_micros >= 0)
      )`,
    ];
  },
};
