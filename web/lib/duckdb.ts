// In-browser DuckDB-WASM data layer. The published Parquet is loaded once into an
// `individuals` table; the map, the timeline histogram, the facet filters, AND the
// user SQL console all run against this same in-browser analytical store.
import * as duckdb from "@duckdb/duckdb-wasm";
import type { Table } from "apache-arrow";

const PARQUET_URL = "/data/aadr_v62.parquet";

let dbPromise: Promise<duckdb.AsyncDuckDB> | null = null;
let connPromise: Promise<duckdb.AsyncDuckDBConnection> | null = null;

async function makeDB(): Promise<duckdb.AsyncDuckDB> {
  // Resolve the best WASM bundle from the jsDelivr CDN (no bundler/wasm config needed).
  const bundles = duckdb.getJsDelivrBundles();
  const bundle = await duckdb.selectBundle(bundles);
  // Cross-origin worker: wrap the CDN worker in a same-origin Blob (the documented pattern).
  const workerUrl = URL.createObjectURL(
    new Blob([`importScripts("${bundle.mainWorker}");`], { type: "text/javascript" }),
  );
  const worker = new Worker(workerUrl);
  const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
  const db = new duckdb.AsyncDuckDB(logger, worker);
  await db.instantiate(bundle.mainModule, bundle.pthreadWorker);
  URL.revokeObjectURL(workerUrl);
  return db;
}

/** Get (creating once) a connection with the `individuals` table loaded. */
export function getConn(): Promise<duckdb.AsyncDuckDBConnection> {
  if (!connPromise) {
    connPromise = (async () => {
      dbPromise ??= makeDB();
      const db = await dbPromise;
      const conn = await db.connect();
      const res = await fetch(PARQUET_URL);
      if (!res.ok) throw new Error(`Failed to fetch ${PARQUET_URL}: ${res.status}`);
      const buf = new Uint8Array(await res.arrayBuffer());
      await db.registerFileBuffer("aadr.parquet", buf);
      await conn.query("CREATE TABLE individuals AS SELECT * FROM read_parquet('aadr.parquet')");
      return conn;
    })();
  }
  return connPromise;
}

/** Run a SQL string and return the Arrow table. */
export async function query(sql: string): Promise<Table> {
  const conn = await getConn();
  return conn.query(sql);
}

/** Run SQL and return plain JS rows (BigInts coerced to numbers for display). */
export async function queryRows<T = Record<string, unknown>>(sql: string): Promise<T[]> {
  const table = await query(sql);
  return table.toArray().map((row) => {
    const obj = row.toJSON();
    for (const k of Object.keys(obj)) {
      if (typeof obj[k] === "bigint") obj[k] = Number(obj[k]);
    }
    return obj as T;
  });
}
