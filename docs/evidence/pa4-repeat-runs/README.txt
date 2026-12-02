commit 991ba673f6bb6b0b14eec8707b2968917a7e19c2 (PR #37, after the checker fix)
sets: dev = eval/leetkob-eval, own = eval/own-cases; runs 1, 2, 3 one after the other, 2026-12-02 07:49-07:51 UTC
for each run: npm run checker -- <set> --out predictions.jsonl --calls calls.jsonl
             node eval/leetkob-eval/eval.mjs --data <set> --predictions predictions.jsonl
model claude-haiku-5-5 at Anthropic, concurrency 4
compare: node compare.js . dev own > compare.txt
