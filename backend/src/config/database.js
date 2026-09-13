const { Pool } = require("pg");
const env = require("./env");

const pool = new Pool({
  connectionString: env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
});

pool.on("error", (err) => {
  console.error("Unexpected PostgreSQL client error:", err);
});

async function query(text, params) {
  const start = Date.now();

  const result = await pool.query(text, params);

  if (env.NODE_ENV !== "production") {
    console.log("Executed query", {
      text,
      duration: `${Date.now() - start}ms`,
      rows: result.rowCount,
    });
  }

  return result;
}

async function getClient() {
  return pool.connect();
}

module.exports = {
  pool,
  query,
  getClient,
};
