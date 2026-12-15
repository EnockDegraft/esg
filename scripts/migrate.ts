/**
 * Applies db/migrations/*.sql in name order, once each, then records the repo's form and rule set
 * definitions in form_versions / rule_sets so every stored result can point at the exact version.
 *
 *   npm run db:migrate
 *   npm run db:migrate -- --refresh-definitions   (local only, before go-live: overwrite changed definitions)
 */
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import mysql, { type RowDataPacket } from 'mysql2/promise';
import formV1 from '../src/rules-engine/definitions/form.v1.json';
import rulesV1 from '../src/rules-engine/definitions/rules.v1.json';
import rulesV2 from '../src/rules-engine/definitions/rules.v2.json';
import { createEngine } from '../src/rules-engine/validate';

const definitions = [
  { form: formV1, rules: rulesV1 },
  { form: formV1, rules: rulesV2 },
];
const refresh = process.argv.includes('--refresh-definitions');

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set (copy .env.example to .env.local)');
  if (refresh && process.env.NODE_ENV === 'production') throw new Error('--refresh-definitions is not allowed in production');

  const conn = await mysql.createConnection({ uri: url, multipleStatements: true, timezone: 'Z' });
  try {
    await conn.query("SET time_zone = '+00:00'");
    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        name       VARCHAR(200) NOT NULL PRIMARY KEY,
        checksum   CHAR(64)     NOT NULL,
        applied_at DATETIME(3)  NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      ) ENGINE=InnoDB`);

    const [appliedRows] = await conn.query<RowDataPacket[]>('SELECT name, checksum FROM schema_migrations');
    const applied = new Map(appliedRows.map((r) => [r.name as string, r.checksum as string]));

    const dir = path.join(process.cwd(), 'db', 'migrations');
    const files = (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort();

    for (const file of files) {
      const sql = await readFile(path.join(dir, file), 'utf8');
      const checksum = createHash('sha256').update(sql).digest('hex');
      const previous = applied.get(file);
      if (previous) {
        if (previous !== checksum) {
          throw new Error(`${file} was changed after it was applied. Add a new migration instead of editing it.`);
        }
        continue;
      }
      console.log(`applying ${file}`);
      // MySQL commits DDL implicitly, so a failed migration must be fixed by hand before re-running.
      await conn.query(sql);
      await conn.execute('INSERT INTO schema_migrations (name, checksum) VALUES (?, ?)', [file, checksum]);
    }

    for (const { form, rules } of definitions) {
      const engine = createEngine(rules, form); // refuses to record an invalid definition
      await conn.execute(
        `INSERT IGNORE INTO form_versions (version, definition, published_by, effective_from) VALUES (?, ?, 'repo', ?)`,
        [engine.form.version, JSON.stringify(form), engine.ruleSet.effectiveFrom],
      );
      await conn.execute(
        `INSERT IGNORE INTO rule_sets (version, form_version, rules, published_by, effective_from) VALUES (?, ?, ?, 'repo', ?)`,
        [engine.ruleSet.version, engine.form.version, JSON.stringify(rules), engine.ruleSet.effectiveFrom],
      );

      // A published version must never change. Before go-live, a local database can be refreshed with
      // --refresh-definitions; otherwise a difference is reported so it is not missed.
      const checks = [
        { table: 'form_versions', column: 'definition', version: engine.form.version, json: JSON.stringify(form) },
        { table: 'rule_sets', column: 'rules', version: engine.ruleSet.version, json: JSON.stringify(rules) },
      ];
      for (const c of checks) {
        const [rows] = await conn.execute<RowDataPacket[]>(
          `SELECT ${c.column} = CAST(? AS JSON) AS same FROM ${c.table} WHERE version = ?`,
          [c.json, c.version],
        );
        if (rows[0]?.same) continue;
        if (refresh) {
          await conn.execute(`UPDATE ${c.table} SET ${c.column} = CAST(? AS JSON) WHERE version = ?`, [c.json, c.version]);
          console.log(`refreshed ${c.table} version ${c.version} from the repo`);
        } else {
          console.warn(`WARNING: ${c.table} version ${c.version} in the database differs from the repo. Publish a new version, or (local, before go-live only) run with --refresh-definitions.`);
        }
      }
    }
    console.log('database is up to date');
  } finally {
    await conn.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
