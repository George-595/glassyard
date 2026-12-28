import type { DbClient } from '@glassyard/server/db';
import type { LlmUsage } from '@glassyard/server/llm';
import { MODEL_PRICES } from '../config/model-prices.ts';
import { createRepositories } from '../repositories/index.ts';

/* A hard total on what paid AI calls may cost, for everyone together. The most a call could cost is set aside
   before it is made, and swapped for what it did cost afterwards. A crash in between leaves the larger
   figure standing: the total can only be too careful. */

export interface SpendLimit {
  /** The model every call uses, and so its price. */
  model: string;
  budgetUsd: number;
}
/** Settles one call: what it used, 'nothing' when it was not charged, or 'unknown' to keep the most. */
export type Settle = (
  used: { model: string; usage: LlmUsage } | 'nothing' | 'unknown',
) => Promise<void>;

export function createSpend(
  db: DbClient,
  o: SpendLimit & { id: string; call: { inputTokens: number; outputTokens: number } },
) {
  const price = MODEL_PRICES[o.model];
  if (!price) throw new Error(`no price for the model "${o.model}" (config/model-prices.ts)`);
  const totals = createRepositories(db).spend;
  const budget = Math.floor(o.budgetUsd * 1_000_000);
  const most = Math.ceil(o.call.inputTokens * price.input + o.call.outputTokens * price.output);

  const costOf = (u: LlmUsage): number =>
    Math.ceil(
      // writing to the prompt cache is dearer than plain input and reading is cheaper: never under-count
      ((u.inputTokens ?? 0) +
        2 * (u.cacheCreationInputTokens ?? 0) +
        (u.cacheReadInputTokens ?? 0)) *
        price.input +
        (u.outputTokens ?? 0) * price.output,
    );

  return {
    /** Whether another call would fit. */
    left: async (): Promise<boolean> => (await totals.total(o.id)) + most <= budget,
    /** Sets the most one call can cost aside, or null when it would go over the total. */
    async reserve(): Promise<Settle | null> {
      if (!(await totals.addWithin(o.id, most, budget, new Date()))) return null;
      return async (used) => {
        // a fallback model has its own price, and a reply without counts says nothing: keep the most
        const cost =
          used === 'nothing'
            ? 0
            : used === 'unknown' || used.model !== o.model || used.usage.outputTokens === undefined
              ? most
              : costOf(used.usage);
        if (cost !== most) await totals.adjust(o.id, cost - most, new Date());
      };
    },
    /** Millionths of a dollar so far. */
    total: (): Promise<number> => totals.total(o.id),
  };
}
export type Spend = ReturnType<typeof createSpend>;
