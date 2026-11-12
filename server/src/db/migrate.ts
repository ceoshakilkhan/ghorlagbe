import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { pool } from "./pool.js";

const schema = await readFile(
  join(dirname(fileURLToPath(import.meta.url)), "schema.sql"),
  "utf8",
);
await pool.query(schema);
console.log("Database schema is ready.");
await pool.end();
