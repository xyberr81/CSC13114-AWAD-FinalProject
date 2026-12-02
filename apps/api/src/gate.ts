// The human gate (brief §3, pa4-human-gate.md): which verdicts are queued for the TA, the TA's
// decisions, and whether a lab may be published. The review queue and Publish read the queue from
// the same SQL here, so Publish can never count a different set than the TA was shown.
import { sql, type SQL } from 'drizzle-orm';
import type { Db } from './db/client.js';
import {
  labConstraints,
  labs,
  submissions,
  users,
  verdictDecisions,
  verdicts,
} from './db/schema.js';
import type { EvidenceLine } from './db/schema.js';

/** The database or a transaction of it. */
export type Executor = Pick<Db, 'execute'>;

/**
 * CTEs `counted` (each student's latest submission, FAQ-02) and `chosen` (the verdict ids of the
 * queue: every violation and unsure, and ceil(10%) of the passes in the order of
 * md5(seed:submission:constraint), pa4-human-gate.md §1). Use as `with ${queueCtes(labId)}, …`.
 */
export function queueCtes(labId: number): SQL {
  return sql`
    counted as (
      select distinct on (s.student_id) s.id, s.student_id, s.created_at, s.status
      from ${submissions} s
      where s.lab_id = ${labId}
      order by s.student_id, s.created_at desc, s.id desc
    ),
    passes as (
      select v.id,
             row_number() over (
               order by md5(l.sample_seed || ':' || v.submission_id || ':' || v.constraint_id) collate "C",
                        v.id
             ) as rank,
             count(*) over () as total
      from ${verdicts} v
      join counted c on c.id = v.submission_id
      cross join (select sample_seed from ${labs} where id = ${labId}) l
      where v.verdict = 'pass'
    ),
    chosen as (
      select v.id
      from ${verdicts} v
      join counted c on c.id = v.submission_id
      where v.verdict in ('violation', 'unsure')
      union all
      select id from passes where rank <= (total + 9) / 10
    )`;
}

/** The latest decision of each verdict, as a lateral join on `v` (a verdicts row). */
export const latestDecision = sql`
  left join lateral (
    select d.after as decision_verdict, d.evidence as decision_evidence,
           du.id as decision_ta_id, du.email as decision_ta_email,
           floor(extract(epoch from d.created_at) * 1000)::bigint as decision_ms
    from ${verdictDecisions} d
    join ${users} du on du.id = d.ta_id
    where d.verdict_id = v.id
    order by d.id desc
    limit 1
  ) dec on true`;

export interface DecisionColumns {
  decision_verdict: string | null;
  decision_evidence: EvidenceLine[] | null;
  decision_ta_id: number | null;
  decision_ta_email: string | null;
  decision_ms: string | null;
}

export function decisionView(row: DecisionColumns) {
  if (row.decision_verdict === null) return null;
  return {
    verdict: row.decision_verdict,
    evidence: row.decision_evidence ?? [],
    by: { id: row.decision_ta_id!, email: row.decision_ta_email! },
    at: new Date(Number(row.decision_ms)).toISOString(),
  };
}

export const decisionSchema = {
  type: 'object',
  nullable: true,
  properties: {
    verdict: { type: 'string' },
    evidence: {
      type: 'array',
      items: {
        type: 'object',
        properties: { line: { type: 'integer' }, text: { type: 'string' } },
      },
    },
    by: {
      type: 'object',
      properties: { id: { type: 'integer' }, email: { type: 'string' } },
    },
    at: { type: 'string' },
  },
} as const;

export interface VerdictRow extends DecisionColumns, Record<string, unknown> {
  constraint_id: number;
  code: string;
  text: string;
  deduction: number;
  verdict: string;
  evidence: EvidenceLine[];
  source: string;
  unsure_reason: string | null;
}

/** Every verdict of a submission with its constraint and latest decision, by constraint id. */
export async function verdictsOf(db: Executor, submissionId: number) {
  const { rows } = await db.execute<VerdictRow>(sql`
    select v.constraint_id, lc.code, lc.text, lc.deduction, v.verdict, v.evidence, v.source,
           v.unsure_reason, dec.*
    from ${verdicts} v
    join ${labConstraints} lc on lc.id = v.constraint_id
    ${latestDecision}
    where v.submission_id = ${submissionId}
    order by v.constraint_id`);
  return rows;
}

export function verdictView(r: VerdictRow) {
  return {
    constraint: { code: r.code, text: r.text, deduction: r.deduction },
    verdict: r.verdict,
    evidence: r.evidence,
    source: r.source,
    unsureReason: r.unsure_reason,
    decision: decisionView(r),
  };
}

/** Why the lab may not be published yet, or null when it may (pa4-human-gate.md §3.1, rules 2–3). */
export async function publishBlocker(db: Executor, labId: number): Promise<string | null> {
  const { rows } = await db.execute<{ unfinished: number; undecided: number }>(sql`
    with ${queueCtes(labId)}
    select
      (select count(*)::int from counted c
        where c.status in ('queued', 'judging')
           or (c.status = 'accepted'
               and (select count(*) from ${verdicts} v where v.submission_id = c.id)
                 < (select count(*) from ${labConstraints} lc where lc.lab_id = ${labId}))
      ) as unfinished,
      (select count(*)::int from chosen
        where not exists (select 1 from ${verdictDecisions} d where d.verdict_id = chosen.id)
      ) as undecided`);
  const { unfinished, undecided } = rows[0]!;
  if (unfinished > 0) {
    return `${unfinished} counted ${unfinished === 1 ? 'submission is' : 'submissions are'} still being judged or reviewed.`;
  }
  if (undecided > 0) {
    return `${undecided} queued ${undecided === 1 ? 'verdict has' : 'verdicts have'} no TA decision.`;
  }
  return null;
}
