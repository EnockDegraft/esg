import 'server-only';
import { z } from 'zod';

const groups = z
  .string()
  .default('')
  .transform((s) =>
    s
      .split(';')
      .map((g) => g.trim())
      .filter(Boolean),
  );

const int = (fallback: number) => z.coerce.number().int().positive().default(fallback);

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    DATABASE_URL: z.string().startsWith('mysql://'),
    AUTH_MODE: z.enum(['ad', 'dev']).default('ad'),
    LDAP_URL: z.string().optional(),
    LDAP_BASE_DN: z.string().optional(),
    LDAP_BIND_DN: z.string().optional(),
    LDAP_BIND_PASSWORD: z.string().optional(),
    LDAP_TLS_REJECT_UNAUTHORIZED: z
      .enum(['true', 'false'])
      .default('true')
      .transform((v) => v === 'true'),
    ROLE_GROUPS_RM: groups,
    ROLE_GROUPS_SUPERVISOR: groups,
    ROLE_GROUPS_ESG: groups,
    ROLE_GROUPS_MANAGEMENT: groups,
    ROLE_GROUPS_ADMIN: groups,
    SESSION_IDLE_MINUTES: int(30),
    SESSION_MAX_HOURS: int(8),
    LOGIN_MAX_FAILURES_PER_USER: int(5),
    LOGIN_MAX_FAILURES_PER_IP: int(20),
    LOGIN_WINDOW_MINUTES: int(15),
    APP_URL: z.url().default('http://localhost:3000'),
  })
  .superRefine((env, ctx) => {
    if (env.AUTH_MODE === 'dev' && env.NODE_ENV === 'production') {
      ctx.addIssue({ code: 'custom', path: ['AUTH_MODE'], message: 'AUTH_MODE=dev is not allowed in production' });
    }
    if (env.AUTH_MODE === 'ad') {
      for (const key of ['LDAP_URL', 'LDAP_BASE_DN', 'LDAP_BIND_DN', 'LDAP_BIND_PASSWORD'] as const) {
        if (!env[key]) ctx.addIssue({ code: 'custom', path: [key], message: `${key} is required when AUTH_MODE=ad` });
      }
      if (env.NODE_ENV === 'production' && env.LDAP_URL && !env.LDAP_URL.startsWith('ldaps://')) {
        ctx.addIssue({ code: 'custom', path: ['LDAP_URL'], message: 'LDAP_URL must use ldaps:// in production' });
      }
    }
  });

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

/** Validated environment. Parsed on first use so `next build` does not need secrets. */
export function env(): Env {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      const lines = parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n');
      throw new Error(`Invalid environment configuration (see .env.example):\n${lines}`);
    }
    cached = parsed.data;
  }
  return cached;
}
