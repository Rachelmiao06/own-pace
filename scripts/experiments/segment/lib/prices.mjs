// Paid-tier list prices in US dollars per 1 million tokens, read from Google's pricing page on 2026-12-03
// (https://ai.google.dev/gemini-api/docs/pricing). Output price includes thinking tokens. Re-check before
// relying on them: Google says prices can change 30 days after posting, and 3.6/3.8 Flash double on 2027-01-01.
export const prices = {
  "gemini-3.1-flash-lite": { input: 0.25, output: 1.5 },
  "gemini-3.5-flash-lite": { input: 0.3, output: 2.5 },
  "gemini-3.6-flash": { input: 0.75, output: 3.75, from2027: { input: 1.5, output: 7.5 } },
  "gemini-3.8-flash": { input: 0.75, output: 3.75, from2027: { input: 1.5, output: 7.5 } },
  "gemini-4-hydrogen": { input: 1.5, output: 7.5 },
  "gemini-4-neon": { input: 3, output: 15 },
  "gemini-4-carbon": { input: 4, output: 20 },
};

export function cost(model, usage) {
  const price = prices[model];
  if (!price || !usage) return null;
  return (usage.input * price.input + (usage.output + usage.thought) * price.output) / 1e6;
}
