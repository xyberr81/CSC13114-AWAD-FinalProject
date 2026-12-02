// Compares the predictions of runs 1..3 of each set: pairs whose verdict changed, recall and unsure.
import { readFileSync } from 'node:fs';
const [root, ...sets] = process.argv.slice(2);
for (const set of sets) {
  const runs = [1, 2, 3].map(
    (n) =>
      new Map(
        readFileSync(`${root}/run${n}/${set}/predictions.jsonl`, 'utf8')
          .trim()
          .split('\n')
          .map(JSON.parse)
          .map((p) => [`${p.solution} ${p.constraint}`, p]),
      ),
  );
  const changed = [...runs[0].keys()].filter(
    (k) => new Set(runs.map((r) => r.get(k)?.verdict)).size > 1,
  );
  const ev = [1, 2, 3].map((n) => readFileSync(`${root}/run${n}/${set}/eval.txt`, 'utf8'));
  const metric = (t, name) =>
    t
      .match(new RegExp(`${name}\\s+(\\S+%) \\((\\d+/\\d+)\\)`))
      .slice(1)
      .join(' ');
  console.log(
    set,
    'pairs',
    runs[0].size,
    'changed',
    changed.length,
    changed.map((k) => `${k}: ${runs.map((r) => r.get(k)?.verdict).join('/')}`),
  );
  ev.forEach((t, i) =>
    console.log(
      `  run${i + 1}`,
      'wrongful',
      t.match(/wrongful deductions\s+(\d+)/)[1],
      '| recall',
      metric(t, 'recall'),
      '| unsure',
      metric(t, 'unsure rate'),
      '|',
      t.trim().split('\n').at(-1),
    ),
  );
  // Evidence changes among violations that stayed violations
  const evChanged = [...runs[0].keys()].filter(
    (k) =>
      runs.every((r) => r.get(k)?.verdict === 'violation') &&
      new Set(runs.map((r) => JSON.stringify(r.get(k).evidence.map((e) => e.line)))).size > 1,
  );
  console.log('  violations whose cited lines changed:', evChanged.length, evChanged);
}
