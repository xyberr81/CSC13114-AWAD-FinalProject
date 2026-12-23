// Reviews one Accepted submission against its lab's constraints. No database, no queue: the
// review job and the checker CLI pass the data in and store what comes back.
import { inSpan } from '../trace.js';
import { checkBanList, type HardRuleResult } from './hard-rules.js';
import {
  answerSchema,
  ask,
  judgeAnswer,
  type JudgedAnswer,
  type ModelCall,
  type ModelClient,
} from './limits.js';
import { buildPrompt, redact, SYSTEM_PROMPT } from './prompt.js';
import type { Evidence, UnsureReason, VerdictSource } from './verdict.js';

export * from './verdict.js';
export type { ModelCall, ModelClient, ModelReply, ModelRequest } from './limits.js';

/** What a review may see: no student identity, and no deduction (the TA decides marks). */
export interface ReviewInput {
  statement: string;
  constraints: { code: string; text: string }[];
  code: string;
}

interface VerdictBase {
  /** The constraint's code, e.g. `C1`. */
  constraint: string;
  evidence: Evidence[];
  source: VerdictSource;
  /** The model's own words, when it gave any (FAQ-08, FAQ-09). */
  explanation?: string;
}

/** An unsure verdict always has a reason (FAQ-09); the others never do. */
export type Verdict = VerdictBase &
  (
    | { verdict: 'pass' | 'violation'; unsureReason: null }
    | { verdict: 'unsure'; unsureReason: UnsureReason }
  );

export interface ReviewOptions {
  /** MODEL_OFF=1: hard rules only, and no network connection. */
  modelOff: boolean;
  model: ModelClient;
  /** The review job writes the entry to `model_calls`; the checker CLI writes it to a file. */
  logCall: (call: ModelCall) => void | Promise<void>;
  /** Per model call; MODEL_TIMEOUT_MS when left out. */
  timeoutMs?: number;
  /** Brief §3: a cost cap per lab. Checked before every call; without it, nothing is capped. */
  costCap?: CostCap;
}

export interface CostCap {
  capUsd: number;
  /** What the lab has spent so far, calls of this review included. */
  spentUsd: () => number | Promise<number>;
}

/** The default cap of one lab: about 50 times what a lab of 80 costs with claude-haiku-5-5. */
export const LAB_COST_CAP_USD = 1;

/** How long one model call may take. */
export const MODEL_TIMEOUT_MS = 60_000;

/** Hard rules first; only what they cannot decide is left to the model. */
export async function review(input: ReviewInput, options: ReviewOptions): Promise<Verdict[]> {
  const verdicts: Verdict[] = [];
  for (const constraint of input.constraints) {
    const decided = await hardRules(constraint, input.code);
    verdicts.push(
      decided
        ? { constraint: constraint.code, ...decided, source: 'hard_rule', unsureReason: null }
        : {
            constraint: constraint.code,
            ...(await askAbout(constraint, input, options)),
            source: 'model',
          },
    );
  }
  return verdicts;
}

/** The hard rules for one constraint, as a step of the trace. The code and the evidence stay out of it. */
function hardRules(
  constraint: ReviewInput['constraints'][number],
  code: string,
): Promise<HardRuleResult | null> {
  return inSpan('hard rules', { 'leetkob.constraint': constraint.code }, async (span) => {
    const decided = await checkBanList(constraint.text, code);
    span.setAttributes({
      'leetkob.hard_rules.decided': decided !== null,
      ...(decided ? { 'leetkob.verdict': decided.verdict } : {}),
    });
    return decided;
  });
}

async function askAbout(
  constraint: ReviewInput['constraints'][number],
  { statement, code }: ReviewInput,
  { modelOff, model, logCall, timeoutMs = MODEL_TIMEOUT_MS, costCap }: ReviewOptions,
): Promise<JudgedAnswer> {
  if (modelOff) return { verdict: 'unsure', evidence: [], unsureReason: 'model_off' };
  if (costCap && (await costCap.spentUsd()) >= costCap.capUsd) {
    return { verdict: 'unsure', evidence: [], unsureReason: 'cost_limit' };
  }
  const request = {
    system: SYSTEM_PROMPT,
    prompt: buildPrompt({ statement, constraint, code }),
    schema: answerSchema(constraint.code),
  };
  const result = await ask(model, request, { timeoutMs, logCall });
  if (!result.ok) return { verdict: 'unsure', evidence: [], unsureReason: result.reason };
  return judgeAnswer(result.text, constraint.code, { source: code, sent: redact(code) });
}
