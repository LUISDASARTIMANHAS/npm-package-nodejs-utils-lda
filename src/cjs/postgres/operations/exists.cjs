const { queryPostgres } = require("../connection.cjs");
const { runPostgresOperation } = require("../logger.cjs");
const { quoteIdentifier, buildWhereClause } = require("../utils.cjs");

/**
 * Verifica se existe ao menos uma linha correspondente ao filtro.
 *
 * @param {string} tableName
 * @param {object} [filter={}]
 * @returns {Promise<boolean>}
 */
async function existsRow(tableName, filter = {}, database) {
	const quotedTable = quoteIdentifier(tableName);
	const { clause, params } = buildWhereClause(filter);

	const sql = `SELECT EXISTS(SELECT 1 FROM ${quotedTable} ${clause}) AS "exists"`.trim();
	return runPostgresOperation(
		{ operation: "existsRow", tableName },
		async () => {
			const result = await queryPostgres(sql, params, database);
			return Boolean(result.rows[0]?.exists);
		},
	);
}

module.exports = {
	existsRow,
};
