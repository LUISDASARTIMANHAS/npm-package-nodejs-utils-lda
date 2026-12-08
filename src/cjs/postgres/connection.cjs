require("dotenv/config");

const { Pool } = require("pg");
const { log, logError } = require("../logger/index.cjs");
const { POSTGRES_LOG_FILE, formatPostgresError } = require("./logger.cjs");

let pool = null;

/**
 * Conecta ao PostgreSQL reutilizando pool.
 *
 * @param {string} [connectionString]
 * @param {import("pg").PoolConfig} [options={}]
 * @returns {Promise<import("pg").Pool>}
 */
async function connectPostgres(connectionString, options = {}) {
	if (pool) {
		return pool;
	}

	const uri =
		connectionString ||
		process.env.POSTGRES_CONNECTION_STRING ||
		process.env.DATABASE_URL ||
		process.env.CONNECTION_STRING;

	if (!uri && !options.host) {
		const err = new Error(
			"POSTGRES_CONNECTION_STRING, DATABASE_URL or CONNECTION_STRING not defined",
		);
		logError(`[POSTGRES] [connectPostgres] Falha de configuração: ${err.message}`, POSTGRES_LOG_FILE);
		throw err;
	}

	const newPool = new Pool({
		...(uri ? { connectionString: uri } : {}),
		max: 20,
		idleTimeoutMillis: 30000,
		connectionTimeoutMillis: 10000,
		...options,
	});

	log("[POSTGRES] [connectPostgres] Conectando ao PostgreSQL...", POSTGRES_LOG_FILE);

	try {
		const client = await newPool.connect();

		try {
			await client.query("SELECT NOW()");
		} finally {
			client.release();
		}

		pool = newPool;
		global.connection = pool;

		log("[POSTGRES] [connectPostgres] PostgreSQL conectado com sucesso", POSTGRES_LOG_FILE);

		return pool;
	} catch (error) {
		logError(
			`[POSTGRES] [connectPostgres] Falha ao conectar ao PostgreSQL: ${formatPostgresError(error)}`,
			POSTGRES_LOG_FILE,
		);
		throw error;
	}
}

/**
 * Retorna o pool ativo ou conecta automaticamente.
 *
 * @returns {Promise<import("pg").Pool>}
 */
async function getPostgresPool() {
	if (pool) {
		return pool;
	}

	return connectPostgres();
}

/**
 * Executa uma query SQL parametrizada.
 *
 * @param {string} text
 * @param {Array} [params=[]]
 * @returns {Promise<import("pg").QueryResult>}
 */
async function queryPostgres(text, params = []) {
	if (!text || typeof text !== "string") {
		throw new TypeError("SQL query text must be a non-empty string");
	}

	const activePool = await getPostgresPool();
	try {
		return await activePool.query(text, params);
	} catch (error) {
		const sqlPreview = text.replace(/\s+/g, " ").trim().slice(0, 120);
		logError(
			`[POSTGRES] [queryPostgres] Falha na query (${sqlPreview}): ${formatPostgresError(error)}`,
			POSTGRES_LOG_FILE,
		);
		throw error;
	}
}

/**
 * Executa operações dentro de uma transação PostgreSQL.
 *
 * @template T
 * @param {(client: import("pg").PoolClient) => Promise<T>} callback
 * @returns {Promise<T>}
 */
async function withPostgresTransaction(callback) {
	if (typeof callback !== "function") {
		throw new TypeError("Transaction callback must be a function");
	}

	const activePool = await getPostgresPool();
	const client = await activePool.connect();
	const start = Date.now();

	try {
		await client.query("BEGIN");
		const result = await callback(client);
		await client.query("COMMIT");
		log(
			`[POSTGRES] [withPostgresTransaction] Transação concluída (COMMIT, ${Date.now() - start}ms)`,
			POSTGRES_LOG_FILE,
		);
		return result;
	} catch (error) {
		await client.query("ROLLBACK");
		logError(
			`[POSTGRES] [withPostgresTransaction] Transação revertida (ROLLBACK, ${Date.now() - start}ms): ${formatPostgresError(error)}`,
			POSTGRES_LOG_FILE,
		);
		throw error;
	} finally {
		client.release();
	}
}

/**
 * Fecha o pool de conexões PostgreSQL.
 *
 * @returns {Promise<void>}
 */
async function closePostgres() {
	if (!pool) return;

	await pool.end();
	pool = null;

	if (global.connection) {
		delete global.connection;
	}

	log("[POSTGRES] [closePostgres] PostgreSQL desconectado", POSTGRES_LOG_FILE);
}

module.exports = {
	connectPostgres,
	getPostgresPool,
	queryPostgres,
	withPostgresTransaction,
	closePostgres,
};
