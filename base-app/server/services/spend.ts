import type { DbClient } from '@glassyard/server/db';
import type { LlmUsage } from '@glassyard/server/llm';
import { MODEL_PRICES } from '../config/model-prices.ts';
import { createRepositories } from '../repositories/index.ts';

/* A hard total on what paid AI calls may cost, for everyone together. The most a call could cost is set aside
   before it is made, and swapped for what it did cost afterwards. A crash in between leaves the larger
   figure standing: the total can only be too careful. */

export interface CallSize {
  inputTokens: number;
  outputTokens: number;
}
export interface SpendLimit {
  /** The model every call uses, and so its price. */
  model: string;
  budgetUsd: number;
}
/** Settles one call: what it used, 'nothing' when it was not charged, or 'unknown' to keep the most. */
export type Settle = (
  used: { model: string; usage: LlmUsage } | 'nothing' | 'unknown',
) => Promise<void>;

export function createSpend(db: DbClient, o: SpendLimit & { id: string; usual: CallSize }) {
  const price = MODEL_PRICES[o.model];
  if (!price) throw new Error(`no price for the model "${o.model}" (config/model-prices.ts)`);
  const totals = createRepositories(db).spend;
  const budget = Math.floor(o.budgetUsd * 1_000_000);
  const most = (c: CallSize): number =>
    Math.ceil(c.inputTokens * price.input + c.outputTokens * price.output);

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
    /** Whether another call of the usual size would fit. */
    left: async (): Promise<boolean> => (await totals.total(o.id)) + most(o.usual) <= budget,
    /** Sets aside the most this call can cost, or null when that would go over the total. */
    async reserve(call: CallSize): Promise<Settle | null> {
      const held = most(call);
      if (!(await totals.addWithin(o.id, held, budget, new Date()))) return null;
      return async (used) => {
        // a fallback model has its own price, and a reply without counts says nothing: keep the most
        const cost =
          used === 'nothing'
            ? 0
            : used === 'unknown' || used.model !== o.model || used.usage.outputTokens === undefined
              ? held
              : costOf(used.usage);
        if (cost !== held) await totals.adjust(o.id, cost - held, new Date());
      };
    },
    /** Millionths of a dollar so far. */
    total: (): Promise<number> => totals.total(o.id),
  };
}
export type Spend = ReturnType<typeof createSpend>;
