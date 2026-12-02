// Guardrail 4 of brief §3: a cost cap per lab. Once the lab has spent its cap, every constraint
// still left for the model is unsure with the reason cost_limit, and the model is not called.
// Hard rules cost nothing and still decide the ban lists.
import { describe, expect, it } from 'vitest';
import { check } from '../../src/checker/check.js';
import type { Solution } from '../../src/checker/dataset.js';
import {
  review,
  type ModelCall,
  type ModelClient,
  type ReviewInput,
} from '../../src/review/review.js';

const input: ReviewInput = {
  statement: 'Read n numbers and print their sum.',
  constraints: [
    { code: 'C1', text: 'Do not use `std::accumulate`.' },
    { code: 'C2', text: 'Add the numbers with a loop you wrote yourself.' },
    { code: 'C3', text: 'Read the numbers with a function you wrote yourself.' },
  ],
  code: 'int main() { return 0; }\n',
};

/** Answers pass to everything, and each call costs `costUsd`. */
function paidModel(costUsd: number) {
  const asked: string[] = [];
  const model: ModelClient = {
    name: 'fake/model',
    complete: ({ prompt }) => {
      const code = /^(C\d+):/m.exec(prompt)?.[1] ?? '?';
      asked.push(code);
      return Promise.resolve({
        providerRequestId: `gen-${asked.length}`,
        text: JSON.stringify({ reason: 'ok', constraint: code, verdict: 'pass', evidence: [] }),
        promptTokens: 1,
        completionTokens: 1,
        costUsd,
      });
    },
  };
  return { model, asked };
}

describe('cost cap per lab', () => {
  it('a lab that has spent its cap: the model is not called, and the TA sees why', async () => {
    const { model, asked } = paidModel(0.01);
    const calls: ModelCall[] = [];
    const verdicts = await review(input, {
      modelOff: false,
      model,
      logCall: (call) => void calls.push(call),
      costCap: { capUsd: 1, spentUsd: () => 1 },
    });
    expect(asked).toEqual([]);
    expect(calls).toEqual([]);
    expect(verdicts.map((v) => [v.constraint, v.verdict, v.source, v.unsureReason])).toEqual([
      ['C1', 'pass', 'hard_rule', null],
      ['C2', 'unsure', 'model', 'cost_limit'],
      ['C3', 'unsure', 'model', 'cost_limit'],
    ]);
  });

  it('a lab under its cap is reviewed by the model', async () => {
    const { model, asked } = paidModel(0.01);
    const verdicts = await review(input, {
      modelOff: false,
      model,
      logCall: () => undefined,
      costCap: { capUsd: 1, spentUsd: () => 0.5 },
    });
    expect(asked).toEqual(['C2', 'C3']);
    expect(verdicts.map((v) => v.verdict)).toEqual(['pass', 'pass', 'pass']);
  });

  it('the cap reached halfway: the remaining constraints are unsure, cost_limit', async () => {
    const { model, asked } = paidModel(1);
    let spent = 0;
    const verdicts = await review(input, {
      modelOff: false,
      model,
      logCall: (call) => void (spent += call.costUsd ?? 0),
      costCap: { capUsd: 1, spentUsd: () => spent },
    });
    expect(asked).toEqual(['C2']);
    expect(verdicts.map((v) => [v.constraint, v.verdict, v.unsureReason])).toEqual([
      ['C1', 'pass', null],
      ['C2', 'pass', null],
      ['C3', 'unsure', 'cost_limit'],
    ]);
  });

  it('the checker keeps one cap per problem, as the product keeps one per lab', async () => {
    const { model, asked } = paidModel(1);
    const solution = (id: string): Solution => ({
      id,
      statement: input.statement,
      constraints: input.constraints.slice(1),
      code: input.code,
    });
    const solutions = ['a/s01', 'a/s02', 'b/s01', 'b/s02'].map(solution);
    const { predictions } = await check(solutions, {
      model,
      modelOff: false,
      concurrency: 1,
      labCostCapUsd: 1,
      onCall: () => undefined,
    });
    // One paid call per problem, then its cap is reached; problem b starts with its own cap.
    expect(asked).toHaveLength(2);
    expect(predictions.map((p) => `${p.solution} ${p.constraint} ${p.verdict}`)).toEqual([
      'a/s01 C2 pass',
      'a/s01 C3 unsure',
      'a/s02 C2 unsure',
      'a/s02 C3 unsure',
      'b/s01 C2 pass',
      'b/s01 C3 unsure',
      'b/s02 C2 unsure',
      'b/s02 C3 unsure',
    ]);
  });
});
