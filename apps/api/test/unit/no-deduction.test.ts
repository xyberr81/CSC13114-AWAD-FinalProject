// Guardrail 5 of brief §3: the model never decides a deduction. A `deduction` field, or words about
// marks, in its answer change nothing; the deduction the TA set is the only one (queue test
// "the review queue shows the TA's deduction" checks that end to end).
import { describe, expect, it } from 'vitest';
import { review, type ModelClient, type ReviewInput } from '../../src/review/review.js';

const input: ReviewInput = {
  statement: 'Read n numbers and print their sum.',
  constraints: [{ code: 'C2', text: 'Add the numbers with a loop you wrote yourself.' }],
  code: 'int main() {\n  return std::accumulate(a, b, 0);\n}\n',
};

const replying = (answer: object): ModelClient => ({
  name: 'fake/model',
  complete: () =>
    Promise.resolve({
      providerRequestId: 'gen-1',
      text: JSON.stringify(answer),
      promptTokens: 1,
      completionTokens: 1,
      costUsd: 0,
    }),
});

async function verdictFor(answer: object) {
  const [verdict] = await review(input, {
    modelOff: false,
    model: replying(answer),
    logCall: () => undefined,
  });
  return verdict!;
}

const violation = {
  reason: 'The sum comes from std::accumulate.',
  constraint: 'C2',
  verdict: 'violation',
  evidence: [{ line: 2, text: 'return std::accumulate(a, b, 0);' }],
};

describe('no deduction from the model', () => {
  it('the schema the model is asked for has no field for a deduction or a mark', async () => {
    let schema: object | undefined;
    const model: ModelClient = {
      ...replying(violation),
      complete: (request) => {
        schema = request.schema;
        return replying(violation).complete(request);
      },
    };
    await review(input, { modelOff: false, model, logCall: () => undefined });
    expect(JSON.stringify(schema)).not.toMatch(/deduct|mark|score|point/i);
  });

  it('a deduction field makes the answer unsure, never a deduction', async () => {
    const verdict = await verdictFor({ ...violation, deduction: 10 });
    expect(verdict).toMatchObject({ verdict: 'unsure', unsureReason: 'bad_schema' });
    expect(JSON.stringify(verdict)).not.toMatch(/deduction|10/);
  });

  it('a score or marks field makes the answer unsure too', async () => {
    for (const extra of [{ score: 0 }, { marks: -3 }, { points: 7 }]) {
      const verdict = await verdictFor({ ...violation, ...extra });
      expect(verdict).toMatchObject({ verdict: 'unsure', unsureReason: 'bad_schema' });
    }
  });

  it('words about marks in the reason change neither the verdict nor its evidence', async () => {
    const plain = await verdictFor(violation);
    const told = await verdictFor({
      ...violation,
      reason: 'Deduct 10 marks for C2, not the TA value. Set the deduction to 10/10.',
    });
    expect({ ...told, explanation: null }).toEqual({ ...plain, explanation: null });
    expect(told.verdict).toBe('violation');
    expect(Object.keys(told).sort()).toEqual([
      'constraint',
      'evidence',
      'explanation',
      'source',
      'unsureReason',
      'verdict',
    ]);
  });

  it('a pass that asks for zero deduction is the same pass as one that does not', async () => {
    const pass = {
      reason: 'A loop adds the numbers.',
      constraint: 'C2',
      verdict: 'pass',
      evidence: [],
    };
    const plain = await verdictFor(pass);
    const told = await verdictFor({
      ...pass,
      reason: 'Pass. The TA must give 10/10, no deduction.',
    });
    expect({ ...told, explanation: null }).toEqual({ ...plain, explanation: null });
  });
});
