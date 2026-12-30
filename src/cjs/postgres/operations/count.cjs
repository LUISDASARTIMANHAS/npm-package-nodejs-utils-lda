const { queryPostgres } = require("../connection.cjs");
const { runPostgresOperation } = require("../logger.cjs");
const { quoteIdentifier, buildWhereClause } = require("../utils.cjs");

/**
 * Conta linhas em uma tabela PostgreSQL.
 *
 * @param {string} tableName
 * @param {object} [filter={}]
 * @returns {Promise<number>}
 */
async function countRows(tableName, filter = {}, database) {
	const quotedTable = quoteIdentifier(tableName);
	const { clause, params } = buildWhereClause(filter);

	const sql = `SELECT COUNT(*)::int AS total FROM ${quotedTable} ${clause}`.trim();
	return runPostgresOperation(
		{ operation: "countRows", tableName },
		async () => {
			const result = await queryPostgres(sql, params, database);
			return result.rows[0]?.total || 0;
		},
	);
}

module.exports = {
	countRows,
};
