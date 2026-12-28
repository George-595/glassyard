/** US dollars per million tokens, which is also millionths of a dollar per token. A model that is not here
    cannot be given a budget: add it with its price (the dearest tier, where a model has several). */
export const MODEL_PRICES: Readonly<Record<string, { input: number; output: number }>> = {
  'claude-haiku-5-5': { input: 0.5, output: 2.5 },
  'claude-sonnet-5-6': { input: 2, output: 10 },
  'claude-opus-5-6': { input: 4, output: 20 },
};
