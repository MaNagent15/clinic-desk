// Postgres connection for the panel. DATABASE_URL comes from the root .env (loaded in next.config.mjs)
// or from the Coolify environment.
import pg from 'pg';

// Forgives common paste mistakes in the Coolify field: "DATABASE_URL=" in front, quotes, spaces.
export const databaseUrl = () => String(process.env.DATABASE_URL || '').trim()
  .replace(/^DATABASE_URL\s*=\s*/i, '').replace(/^['"]|['"]$/g, '').trim();

const globalForPool = globalThis;
const pool = globalForPool.__clinicPool || new pg.Pool({ connectionString: databaseUrl(), max: 5, connectionTimeoutMillis: 8000 });
if (process.env.NODE_ENV !== 'production') globalForPool.__clinicPool = pool;

// Same interface as the test adapter: query(sql, params) and tx(fn).
function wrap(client) {
  const self = { query: (sql, params) => client.query(sql, params), tx: fn => fn(self) };
  return self;
}

export const db = {
  query: (sql, params) => pool.query(sql, params),
  async tx(fn) {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await fn(wrap(client));
      await client.query('COMMIT');
      return result;
    } catch (e) {
      await client.query('ROLLBACK').catch(() => {});
      throw e;
    } finally {
      client.release();
    }
  },
};
