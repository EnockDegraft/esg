import { z } from 'zod';

/**
 * A rule condition. Kept deliberately small; see docs/03-system-design.md.
 * - `{ q, eq }`        the answer to q equals a value
 * - `{ q, notIn }`     q is answered with a value outside the list
 * - `{ q, anyOf }`     multi-select q contains any of the codes
 * - `{ q, filled }`    text q is filled in
 * - `{ anyQ, eq }`     any of the questions equals the value
 * - `{ allQ, eq }`     all of the questions equal the value
 * - `{ all }`/`{ any }` combine conditions
 * - `{ anyB }`         a Category B trigger fired (show conditions only)
 */
export type Condition =
  | { q: string; eq: string }
  | { q: string; notIn: string[] }
  | { q: string; anyOf: string[] }
  | { q: string; filled: true }
  | { anyQ: string[]; eq: string }
  | { allQ: string[]; eq: string }
  | { all: Condition[] }
  | { any: Condition[] }
  | { anyB: true };

const key = z.string().min(1);
const value = z.string().min(1);
const list = z.array(value).min(1);

export const conditionSchema: z.ZodType<Condition> = z.lazy(() =>
  z.union([
    z.strictObject({ q: key, eq: value }),
    z.strictObject({ q: key, notIn: list }),
    z.strictObject({ q: key, anyOf: list }),
    z.strictObject({ q: key, filled: z.literal(true) }),
    z.strictObject({ anyQ: z.array(key).min(1), eq: value }),
    z.strictObject({ allQ: z.array(key).min(1), eq: value }),
    z.strictObject({ all: z.array(conditionSchema).min(1) }),
    z.strictObject({ any: z.array(conditionSchema).min(1) }),
    z.strictObject({ anyB: z.literal(true) }),
  ]),
);

const ruleId = z.string().regex(/^[A-Z][A-Z0-9_]*$/, 'rule ids are UPPER_SNAKE_CASE');

export const ruleSetSchema = z.strictObject({
  version: z.number().int().positive(),
  formVersion: z.number().int().positive(),
  effectiveFrom: z.iso.date(),
  notes: z.string().optional(),
  block: z.array(z.strictObject({ id: ruleId, when: conditionSchema, message: z.string().min(1) })),
  triggersB: z
    .array(z.strictObject({ id: ruleId, description: z.string().optional(), when: conditionSchema }))
    .min(1),
  categoryA: z.strictObject({ id: ruleId, description: z.string().optional(), when: conditionSchema }),
  show: z.record(z.string(), conditionSchema),
});

export const questionTypes = ['yesno', 'select', 'multiselect', 'text', 'number'] as const;

export const formSchema = z.strictObject({
  version: z.number().int().positive(),
  notes: z.string().optional(),
  sections: z
    .array(z.strictObject({ id: key, title: z.string().min(1), hiddenWhenBlocked: z.boolean() }))
    .min(1),
  questions: z
    .array(
      z.strictObject({
        key: z.string().regex(/^[a-z][a-z0-9_]*$/, 'question keys are lower_snake_case'),
        row: z.string().min(1),
        section: key,
        type: z.enum(questionTypes),
        label: z.string().min(1),
        required: z.boolean(),
        options: z.array(z.strictObject({ code: value, label: z.string().min(1) })).optional(),
      }),
    )
    .min(1),
});
