require("dotenv/config");

const { Pool } = require("pg");
const { log, logError } = require("../logger/index.cjs");
const { POSTGRES_LOG_FILE, formatPostgresError } = require("./logger.cjs");

let pool = null;
let defaultPoolPromise = null;
const databasePools = new Map();

function getConnectionStringForDatabase(connectionString, database) {
	if (!connectionString || database === undefined) return connectionString;

	const uri = new URL(connectionString);
	if (uri.protocol !== "postgres:" && uri.protocol !== "postgresql:") {
		throw new TypeError("Database-specific connections require a PostgreSQL URL");
	}

	uri.pathname = `/${encodeURIComponent(database)}`;
	return uri.toString();
}

/**
 * Conecta ao PostgreSQL reutilizando pool.
 *
 * @param {string} [connectionString]
 * @param {import("pg").PoolConfig} [options={}]
 * @returns {Promise<import("pg").Pool>}
 */
async function connectPostgres(connectionString, options = {}) {
	const database = options.database;
	if (database !== undefined && (typeof database !== "string" || !database.trim())) {
		throw new TypeError("Database name must be a non-empty string");
	}

	if (database !== undefined) {
		const existingPool = databasePools.get(database);
		if (existingPool) return existingPool;
	} else {
		if (pool) return pool;
		if (defaultPoolPromise) return defaultPoolPromise;
	}

	const uri =
		connectionString ||
		process.env.POSTGRES_CONNECTION_STRING ||
		process.env.DATABASE_URL ||
		process.env.CONNECTION_STRING;
	const databaseUri = getConnectionStringForDatabase(uri, database);

	if (!uri && !options.host) {
		const err = new Error(
			"POSTGRES_CONNECTION_STRING, DATABASE_URL or CONNECTION_STRING not defined",
		);
		logError(`[POSTGRES] [connectPostgres] Falha de configuração: ${err.message}`, POSTGRES_LOG_FILE);
		throw err;
	}

	const newPool = new Pool({
		...(databaseUri ? { connectionString: databaseUri } : {}),
		max: 20,
		idleTimeoutMillis: 30000,
		connectionTimeoutMillis: 10000,
		...options,
	});

	const connectionPromise = (async () => {
		log("[POSTGRES] [connectPostgres] Conectando ao PostgreSQL...", POSTGRES_LOG_FILE);

		try {
			const client = await newPool.connect();

			try {
				await client.query("SELECT NOW()");
			} finally {
				client.release();
			}

			if (database === undefined) {
				pool = newPool;
				global.connection = pool;
			}

			log("[POSTGRES] [connectPostgres] PostgreSQL conectado com sucesso", POSTGRES_LOG_FILE);
			return newPool;
		} catch (error) {
			logError(
				`[POSTGRES] [connectPostgres] Falha ao conectar ao PostgreSQL: ${formatPostgresError(error)}`,
				POSTGRES_LOG_FILE,
			);
			throw error;
		}
	})();

	if (database !== undefined) {
		databasePools.set(database, connectionPromise);
	} else {
		defaultPoolPromise = connectionPromise;
	}

	try {
		return await connectionPromise;
	} catch (error) {
		if (database !== undefined) {
			if (databasePools.get(database) === connectionPromise) {
				databasePools.delete(database);
			}
		} else if (defaultPoolPromise === connectionPromise) {
			defaultPoolPromise = null;
		}
		throw error;
	}
}

/**
 * Retorna o pool ativo ou conecta automaticamente.
 *
 * @param {string} [database] Nome do banco PostgreSQL.
 * @returns {Promise<import("pg").Pool>}
 */
async function getPostgresPool(database) {
	if (database !== undefined) {
		return connectPostgres(undefined, { database });
	}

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
 * @param {string} [database] Nome do banco PostgreSQL.
 * @returns {Promise<import("pg").QueryResult>}
 */
async function queryPostgres(text, params = [], database) {
	if (!text || typeof text !== "string") {
		throw new TypeError("SQL query text must be a non-empty string");
	}

	const activePool = await getPostgresPool(database);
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
 * @param {string} [database] Nome do banco PostgreSQL.
 * @returns {Promise<T>}
 */
async function withPostgresTransaction(callback, database) {
	if (typeof callback !== "function") {
		throw new TypeError("Transaction callback must be a function");
	}

	const activePool = await getPostgresPool(database);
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
 * @param {string} [database] Fecha somente o pool deste banco; sem parâmetro, fecha todos.
 * @returns {Promise<void>}
 */
async function closePostgres(database) {
	if (database !== undefined) {
		const databasePool = databasePools.get(database);
		if (!databasePool) return;

		await (await databasePool).end();
		databasePools.delete(database);
		log("[POSTGRES] [closePostgres] PostgreSQL desconectado", POSTGRES_LOG_FILE);
		return;
	}

	if (!pool && !defaultPoolPromise && databasePools.size === 0) return;

	const poolsToClose = [];
	if (defaultPoolPromise) poolsToClose.push(await defaultPoolPromise);
	for (const databasePool of databasePools.values()) {
		poolsToClose.push(await databasePool);
	}

	await Promise.all([...new Set(poolsToClose)].map((activePool) => activePool.end()));
	pool = null;
	defaultPoolPromise = null;
	databasePools.clear();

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
