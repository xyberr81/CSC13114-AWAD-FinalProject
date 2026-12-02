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
  // Every pair of any run: a pair missing from one run is reported, not counted as a change.
  const keys = [...new Set(runs.flatMap((r) => [...r.keys()]))].sort();
  const missing = keys.filter((k) => runs.some((r) => !r.has(k)));
  const changed = keys
    .filter((k) => !missing.includes(k))
    .filter((k) => new Set(runs.map((r) => r.get(k).verdict)).size > 1);
  const ev = [1, 2, 3].map((n) => readFileSync(`${root}/run${n}/${set}/eval.txt`, 'utf8'));
  const metric = (t, name) =>
    t
      .match(new RegExp(`${name}\\s+(\\S+%) \\((\\d+/\\d+)\\)`))
      .slice(1)
      .join(' ');
  console.log(
    set,
    'pairs',
    keys.length,
    'missing from a run',
    missing.length,
    missing.map((k) => `${k}: in runs ${[1, 2, 3].filter((n) => runs[n - 1].has(k)).join(',')}`),
    'changed',
    changed.length,
    changed.map((k) => `${k}: ${runs.map((r) => r.get(k).verdict).join('/')}`),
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
  const evChanged = keys.filter(
    (k) =>
      runs.every((r) => r.get(k)?.verdict === 'violation') &&
      new Set(runs.map((r) => JSON.stringify(r.get(k).evidence.map((e) => e.line)))).size > 1,
  );
  console.log('  violations whose cited lines changed:', evChanged.length, evChanged);
}
