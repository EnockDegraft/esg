import 'server-only';
import mysql, { type Pool, type PoolConnection, type ResultSetHeader, type RowDataPacket } from 'mysql2/promise';
import { env } from './env';

type Param = string | number | boolean | Date | null | Buffer;

const globalForDb = globalThis as unknown as { esrmPool?: Pool };

/** One pool per process; reused across hot reloads in development. */
export function pool(): Pool {
  if (!globalForDb.esrmPool) {
    globalForDb.esrmPool = mysql.createPool({
      uri: env().DATABASE_URL,
      connectionLimit: 10,
      timezone: 'Z',
      dateStrings: false,
      supportBigNumbers: true,
      bigNumberStrings: false,
      charset: 'utf8mb4',
    });
    // DEFAULT CURRENT_TIMESTAMP and UTC_TIMESTAMP comparisons assume the session runs in UTC.
    globalForDb.esrmPool.pool.on('connection', (conn) => {
      conn.query("SET time_zone = '+00:00'");
    });
  }
  return globalForDb.esrmPool;
}

type Runner = Pool | PoolConnection;

/** SELECT returning typed rows. Always pass values as params, never inside the SQL string. */
export async function query<T>(sql: string, params: Param[] = [], runner: Runner = pool()): Promise<T[]> {
  const [rows] = await runner.execute<RowDataPacket[]>(sql, params);
  return rows as T[];
}

/** INSERT / UPDATE / DELETE. */
export async function execute(sql: string, params: Param[] = [], runner: Runner = pool()): Promise<ResultSetHeader> {
  const [result] = await runner.execute<ResultSetHeader>(sql, params);
  return result;
}

/** Runs fn in a transaction; rolls back if it throws. */
export async function transaction<T>(fn: (conn: PoolConnection) => Promise<T>): Promise<T> {
  const conn = await pool().getConnection();
  try {
    await conn.beginTransaction();
    const result = await fn(conn);
    await conn.commit();
    return result;
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
