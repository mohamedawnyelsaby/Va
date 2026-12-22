// src/lib/plan/generate.ts
// Talking to the model, and nothing else. The route above this decides who may
// ask and what is stored; this module decides what is sent, what comes back,
// and what the caller is told when it does not come back at all.
//
// Every failure is a named reason, never a thrown error, so the screen can say
// what happened in the same words the design specified.

import { planOutputTokens } from '@/lib/ai/daily-ceiling';
import { z } from 'zod';
import { logger } from '@/lib/logger';
import {
  materializePlan,
  modelDaySchema,
  modelItemSchema,
  modelPlanSchema,
  type Brief,
  type ModelDay,
  type ModelItem,
  type PlanDocument,
} from './schema';
import {
  buildAddItemPrompt,
  buildDayPrompt,
  buildGeneratePrompt,
  buildRepairPrompt,
  buildReplaceItemPrompt,
  COMPACT_RETRY,
} from './prompt';

export type PlanFailure = 'ai_unavailable' | 'ai_timeout' | 'ai_busy' | 'ai_malformed';

export const FAILURE_STATUS: Record<PlanFailure, number> = {
  ai_unavailable: 503,
  ai_timeout: 504,
  ai_busy: 503,
  ai_malformed: 502,
};

const GEMINI_TIMEOUT_MS = 20_000;
const OPENAI_TIMEOUT_MS = 25_000;
// Every call for one request, repair included, shares this. It must stay below
// the route's maxDuration (60s), so the route can still refund the budget.
const TOTAL_TIMEOUT_MS = 50_000;
const MAX_OUTPUT_TOKENS = 3000;

/** Defaults checked against https://ai.google.dev/gemini-api/docs/deprecations (2026-10-12). */
function geminiModels(): string[] {
  return (process.env.GEMINI_MODELS || 'gemini-3.8-flash,gemini-3.5-flash-lite')
    .split(',')
    .map((model) => model.trim())
    .filter(Boolean);
}

function openAiModel(): string {
  return process.env.OPENAI_MODEL || 'gpt-4o-mini';
}

export function aiConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  return Boolean(env.GEMINI_API_KEY || env.OPENAI_API_KEY);
}

export interface CallOptions {
  fetchImpl?: typeof fetch;
  maxTokens?: number;
  /** Per-model Gemini timeout, for replies too long for the default. */
  geminiTimeoutMs?: number;
  /** ms since epoch after which no provider call may still be running. */
  deadline?: number;
}

export type CallResult =
  | { ok: true; text: string; /** The provider stopped at the output cap, so the reply is incomplete. */ truncated?: boolean }
  | { ok: false; reason: PlanFailure; detail?: string };

const isTimeout = (error: unknown): boolean =>
  typeof error === 'object' &&
  error !== null &&
  ['TimeoutError', 'AbortError'].includes((error as { name?: string }).name ?? '');

/** One model call: Gemini models in order, then OpenAI. */
export async function callModel(
  system: string,
  user: string,
  options: CallOptions = {}
): Promise<CallResult> {
  const doFetch = options.fetchImpl ?? fetch;
  const maxTokens = options.maxTokens ?? MAX_OUTPUT_TOKENS;

  if (!aiConfigured()) {
    return { ok: false, reason: 'ai_unavailable' };
  }

  const errors: string[] = [];
  let timedOut = false;
  const deadline = options.deadline ?? Date.now() + TOTAL_TIMEOUT_MS;
  const within = (limit: number) => AbortSignal.timeout(Math.max(1, Math.min(limit, deadline - Date.now())));

  const geminiKey = process.env.GEMINI_API_KEY;
  if (geminiKey) {
    for (const model of geminiModels()) {
      if (Date.now() >= deadline) {
        timedOut = true;
        break;
      }
      try {
        const res = await doFetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
          {
            method: 'POST',
            signal: within(options.geminiTimeoutMs ?? GEMINI_TIMEOUT_MS),
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': geminiKey },
            body: JSON.stringify({
              system_instruction: { parts: [{ text: system }] },
              contents: [{ role: 'user', parts: [{ text: user }] }],
              generationConfig: { maxOutputTokens: maxTokens, temperature: 0.7 },
            }),
          }
        );
        if (res.status === 429) {
          errors.push(`${model}: rate limited`);
          continue;
        }
        const data = await res.json().catch(() => null);
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        // A reply the provider cut off at maxOutputTokens is not a reply the
        // model chose to write: it ends mid-object. Say so, so the caller can
        // ask for something that fits instead of trying to repair a fragment.
        if (typeof text === 'string' && text.trim()) {
          return data?.candidates?.[0]?.finishReason === 'MAX_TOKENS'
            ? { ok: true, text, truncated: true }
            : { ok: true, text };
        }
        errors.push(`${model}: ${data?.error?.message || 'empty response'}`);
      } catch (error) {
        if (isTimeout(error)) {timedOut = true;}
        errors.push(`${model}: ${error instanceof Error ? error.message : String(error)}`);
        logger.warn(`[plan] Gemini ${model} failed: ${error instanceof Error ? error.name : 'error'}`);
      }
    }
  }

  const openAiKey = process.env.OPENAI_API_KEY;
  // aiConfigured() is true with only one key, so the chain can be one provider
  // deep without anything saying so. A failure detail that lists only Gemini
  // reads as "Gemini was busy"; it must also say there was nothing behind it.
  if (!openAiKey) {errors.push('openai: not configured');}
  if (openAiKey && Date.now() >= deadline) {
    timedOut = true;
  } else if (openAiKey) {
    try {
      const res = await doFetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        signal: within(OPENAI_TIMEOUT_MS),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${openAiKey}` },
        body: JSON.stringify({
          model: openAiModel(),
          max_tokens: maxTokens,
          temperature: 0.7,
          messages: [
            { role: 'system', content: system },
            { role: 'user', content: user },
          ],
        }),
      });
      const data = await res.json().catch(() => null);
      const text = data?.choices?.[0]?.message?.content;
      if (typeof text === 'string' && text.trim()) {
        return data?.choices?.[0]?.finish_reason === 'length'
          ? { ok: true, text, truncated: true }
          : { ok: true, text };
      }
      errors.push(`openai: ${data?.error?.message || 'empty response'}`);
    } catch (error) {
      if (isTimeout(error)) {timedOut = true;}
      errors.push(`openai: ${error instanceof Error ? error.message : String(error)}`);
      logger.warn('[plan] OpenAI failed');
    }
  }

  const detail = errors.join(' | ').slice(0, 400);
  if (timedOut) {return { ok: false, reason: 'ai_timeout', detail };}
  return { ok: false, reason: 'ai_busy', detail };
}

/** The first JSON object in a reply, with fences and chatter removed. */
export function extractJson(text: string): unknown | null {
  const cleaned = text
    .replace(/^\s*```(?:json)?/i, '')
    .replace(/```\s*$/, '')
    .trim();
  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start === -1 || end <= start) {return null;}
  try {
    return JSON.parse(cleaned.slice(start, end + 1));
  } catch {
    return null;
  }
}

function problems(error: z.ZodError): string[] {
  return error.issues
    .slice(0, 8)
    .map((issue) => `${issue.path.join('.') || 'root'}: ${issue.message}`);
}

export type JsonResult<T> = { ok: true; value: T } | { ok: false; reason: PlanFailure; detail?: string };

/**
 * Ask for one object in a schema. One repair attempt: the model gets its own
 * output and the validation problems. After that, nothing is invented to fill
 * the gap — the caller is told the reply could not be read.
 */
export async function askForJson<S extends z.ZodTypeAny>(
  schema: S,
  system: string,
  user: string,
  options: CallOptions = {}
): Promise<JsonResult<z.infer<S>>> {
  const deadline = options.deadline ?? Date.now() + TOTAL_TIMEOUT_MS;
  const first = await callModel(system, user, { ...options, deadline });
  if (!first.ok) {return first;}

  const parsed = extractJson(first.text);
  const checked = parsed === null ? null : schema.safeParse(parsed);
  if (checked?.success) {return { ok: true, value: checked.data };}

  // Cut off at the output limit: the reply is a fragment, not an answer the
  // model got wrong. Repairing it asks for the same object at the same size and
  // is cut off in the same place, so ask for the same object written smaller
  // instead, in the budget this request already paid for.
  if (first.truncated) {
    const second = await callModel(system, `${user}\n\n${COMPACT_RETRY}`, { ...options, deadline });
    if (!second.ok) {return second;}

    const parsedAgain = extractJson(second.text);
    const checkedAgain = parsedAgain === null ? null : schema.safeParse(parsedAgain);
    if (checkedAgain?.success) {return { ok: true, value: checkedAgain.data };}

    return {
      ok: false,
      reason: 'ai_malformed',
      detail: second.truncated
        ? 'cut off at the output limit twice'
        : 'not JSON after the compact retry',
    };
  }

  const repair = buildRepairPrompt({
    raw: first.text,
    problems: checked ? problems(checked.error) : ['the reply was not JSON'],
  });
  const second = await callModel(repair.system, repair.user, { ...options, deadline });
  if (!second.ok) {return second;}

  const parsedAgain = extractJson(second.text);
  const checkedAgain = parsedAgain === null ? null : schema.safeParse(parsedAgain);
  if (checkedAgain?.success) {return { ok: true, value: checkedAgain.data };}

  return {
    ok: false,
    reason: 'ai_malformed',
    detail: checkedAgain ? problems(checkedAgain.error).join(' | ') : 'not JSON after repair',
  };
}

export interface GenerateArgs {
  brief: Brief;
  today: string;
  timezone: string;
  language: string;
  dayCount: number;
  fetchImpl?: typeof fetch;
}

export type GenerateResult =
  | { ok: true; plan: PlanDocument; removed: string[] }
  | { ok: false; reason: PlanFailure; detail?: string };

export async function generatePlan(args: GenerateArgs): Promise<GenerateResult> {
  const { system, user } = buildGeneratePrompt(args);
  const result = await askForJson(modelPlanSchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: planOutputTokens(args.dayCount),
    ...(args.dayCount > 4 ? { geminiTimeoutMs: 35_000 } : {}),
  });
  if (!result.ok) {return result;}
  const { plan, removed } = materializePlan(args.brief, result.value);
  return { ok: true, plan, removed };
}

export interface FragmentResult<T> {
  ok: boolean;
  value?: T;
  reason?: PlanFailure;
  detail?: string;
}

export async function generateReplacementItem(
  args: Parameters<typeof buildReplaceItemPrompt>[0] & { fetchImpl?: typeof fetch }
): Promise<FragmentResult<ModelItem>> {
  const { system, user } = buildReplaceItemPrompt(args);
  const result = await askForJson(modelItemSchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: 700,
  });
  return result.ok ? { ok: true, value: result.value } : { ok: false, reason: result.reason };
}

export async function generateAddedItem(
  args: Parameters<typeof buildAddItemPrompt>[0] & { fetchImpl?: typeof fetch }
): Promise<FragmentResult<ModelItem>> {
  const { system, user } = buildAddItemPrompt(args);
  const result = await askForJson(modelItemSchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: 700,
  });
  return result.ok ? { ok: true, value: result.value } : { ok: false, reason: result.reason };
}

export async function generateDay(
  args: Parameters<typeof buildDayPrompt>[0] & { fetchImpl?: typeof fetch }
): Promise<FragmentResult<ModelDay>> {
  const { system, user } = buildDayPrompt(args);
  const result = await askForJson(modelDaySchema, system, user, {
    fetchImpl: args.fetchImpl,
    maxTokens: 1200,
  });
  return result.ok ? { ok: true, value: result.value } : { ok: false, reason: result.reason };
}
