// @vitest-environment node
//
// The ceiling that bounds what the two AI endpoints can spend in a day.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  AI_MAX_OUTPUT_TOKENS,
  DEFAULT_AI_DAILY_TOKEN_CEILING,
  aiDailyTokenCeiling,
  chargeAiBudget,
  chargeAiUserBudget,
  refundAiBudget,
} from '@/lib/ai/daily-ceiling';

// Each test charges its own UTC day: the counter is module-level, and a day is
// exactly the unit it resets on.
const day = (n: number, hour = 12) => new Date(Date.UTC(2030, 0, n, hour, 0, 0));

beforeEach(() => {
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
});
afterEach(() => {
  delete process.env.AI_DAILY_TOKEN_CEILING;
  delete process.env.AI_DAILY_USER_TOKEN_CEILING;
});

describe('chargeAiBudget', () => {
  it('charges a request its own route maximum output, never less', async () => {
    const travel = await chargeAiBudget('travel', day(10));
    expect(travel.spent).toBe(AI_MAX_OUTPUT_TOKENS.travel);
    expect(travel.allowed).toBe(true);

    const plan = await chargeAiBudget('plan', day(10));
    expect(plan.spent).toBe(AI_MAX_OUTPUT_TOKENS.travel + AI_MAX_OUTPUT_TOKENS.plan);
  });

  it('is one counter for both endpoints, so a plan can spend the chat budget', async () => {
    process.env.AI_DAILY_TOKEN_CEILING = '3000';
    expect((await chargeAiBudget('plan', day(11))).allowed).toBe(true);
    // The plan used the whole day; a chat request is refused as well.
    const travel = await chargeAiBudget('travel', day(11));
    expect(travel.allowed).toBe(false);
    expect(travel.spent).toBe(4000);
  });

  it('fails closed once the day is spent, and starts again at the next UTC day', async () => {
    process.env.AI_DAILY_TOKEN_CEILING = '3000';
    expect((await chargeAiBudget('plan', day(12))).allowed).toBe(true);
    const spent = await chargeAiBudget('plan', day(12));
    expect(spent.allowed).toBe(false);
    expect(spent.ceiling).toBe(3000);

    const tomorrow = await chargeAiBudget('plan', day(13));
    expect(tomorrow.allowed).toBe(true);
    expect(tomorrow.spent).toBe(AI_MAX_OUTPUT_TOKENS.plan);
  });

  it('reports the reset at the next UTC midnight', async () => {
    const budget = await chargeAiBudget('travel', day(14, 23));
    expect(budget.resetAt.toISOString()).toBe('2030-01-15T00:00:00.000Z');
  });

  it('falls back to the documented default when the env value is nonsense', () => {
    process.env.AI_DAILY_TOKEN_CEILING = '-5';
    expect(aiDailyTokenCeiling()).toBe(DEFAULT_AI_DAILY_TOKEN_CEILING);
    process.env.AI_DAILY_TOKEN_CEILING = 'not a number';
    expect(aiDailyTokenCeiling()).toBe(DEFAULT_AI_DAILY_TOKEN_CEILING);
    expect(DEFAULT_AI_DAILY_TOKEN_CEILING).toBe(200_000);
  });
});

describe('refunds and the per-person counter', () => {
  it('gives a charge back, and never pushes the counter below zero', async () => {
    const at = day(20);
    expect((await chargeAiBudget('travel', at)).spent).toBe(AI_MAX_OUTPUT_TOKENS.travel);

    await refundAiBudget('travel', at);
    // The charge is gone: the next request starts from nothing again.
    expect((await chargeAiBudget('travel', at)).spent).toBe(AI_MAX_OUTPUT_TOKENS.travel);

    // Two refunds with nothing charged cannot create credit for a caller.
    await refundAiBudget('travel', day(21));
    await refundAiBudget('travel', day(21));
    expect((await chargeAiBudget('travel', day(21))).spent).toBe(AI_MAX_OUTPUT_TOKENS.travel);
  });

  it('counts each person separately, and leaves the shared counter alone', async () => {
    process.env.AI_DAILY_USER_TOKEN_CEILING = '2000';
    const at = day(22);

    expect((await chargeAiUserBudget('travel', 'person-a', at)).allowed).toBe(true);
    expect((await chargeAiUserBudget('travel', 'person-a', at)).allowed).toBe(true);
    const third = await chargeAiUserBudget('travel', 'person-a', at);
    expect(third.allowed).toBe(false);
    expect(third.spent).toBe(3000);

    // Someone else still has their own allowance...
    expect((await chargeAiUserBudget('travel', 'person-b', at)).allowed).toBe(true);
    // ...and none of this touched the shared day.
    expect((await chargeAiBudget('travel', at)).spent).toBe(AI_MAX_OUTPUT_TOKENS.travel);
  });
});
