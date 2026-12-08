const { log, logError } = require("../logger/index.cjs");

const POSTGRES_LOG_FILE = "postgres.log";

/**
 * Formata detalhes seguros de erro PostgreSQL/rede sem expor credenciais.
 *
 * @param {any} error
 * @returns {string}
 */
function formatPostgresError(error) {
	if (!error) return "Unknown error";

	const parts = [error.message || String(error)];
	if (error.code) parts.push(`code=${error.code}`);
	if (error.detail) parts.push(`detail=${error.detail}`);
	if (error.hint) parts.push(`hint=${error.hint}`);
	if (error.syscall) parts.push(`syscall=${error.syscall}`);
	if (error.hostname) parts.push(`hostname=${error.hostname}`);

	return parts.join(" | ");
}

/**
 * Executa uma operação PostgreSQL registrando contexto, duração e erros detalhados.
 *
 * @template T
 * @param {object} context
 * @param {string} context.operation
 * @param {string} [context.tableName]
 * @param {string} [context.meta]
 * @param {() => Promise<T>} fn
 * @returns {Promise<T>}
 */
async function runPostgresOperation(
	{ operation, tableName = "-", meta = "" },
	fn,
) {
	const start = Date.now();
	const target = `table=${tableName}${meta ? ` ${meta}` : ""}`;

	try {
		const result = await fn();
		const duration = Date.now() - start;
		log(`[POSTGRES] [${operation}] ${target} (${duration}ms)`, POSTGRES_LOG_FILE);
		return result;
	} catch (error) {
		const duration = Date.now() - start;
		logError(
			`[POSTGRES] [${operation}] Falha em ${target} (${duration}ms): ${formatPostgresError(error)}`,
			POSTGRES_LOG_FILE,
		);
		throw error;
	}
}

module.exports = {
	POSTGRES_LOG_FILE,
	formatPostgresError,
	runPostgresOperation,
};
