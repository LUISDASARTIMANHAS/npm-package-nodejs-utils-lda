const { log, logError } = require("../logger/index.cjs");

const MONGO_LOG_FILE = "mongodb.log";

/**
 * Formata detalhes seguros de erro de banco sem expor credenciais.
 *
 * @param {any} error
 * @returns {string}
 */
function formatMongoError(error) {
	if (!error) return "Unknown error";

	const parts = [error.message || String(error)];
	if (error.code) parts.push(`code=${error.code}`);
	if (error.syscall) parts.push(`syscall=${error.syscall}`);
	if (error.hostname) parts.push(`hostname=${error.hostname}`);

	return parts.join(" | ");
}

/**
 * Executa uma operação MongoDB registrando contexto, duração e erros detalhados.
 *
 * @template T
 * @param {object} context
 * @param {string} context.operation
 * @param {string} [context.databaseName]
 * @param {string} [context.collectionName]
 * @param {string} [context.meta]
 * @param {() => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function runMongoOperation(
	{ operation, databaseName = "-", collectionName = "-", meta = "" },
	fn,
) {
	const start = Date.now();
	const target = `db=${databaseName} collection=${collectionName}${meta ? ` ${meta}` : ""}`;

	try {
		const result = await fn();
		const duration = Date.now() - start;
		log(`[MONGODB] [${operation}] ${target} (${duration}ms)`, MONGO_LOG_FILE);
		return result;
	} catch (error) {
		const duration = Date.now() - start;
		logError(
			`[MONGODB] [${operation}] Falha em ${target} (${duration}ms): ${formatMongoError(error)}`,
			MONGO_LOG_FILE,
		);
		throw error;
	}
}

module.exports = {
	MONGO_LOG_FILE,
	formatMongoError,
	runMongoOperation,
};
