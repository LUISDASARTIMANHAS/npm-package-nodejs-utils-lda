const { queryPostgres } = require("../connection.cjs");
const { runPostgresOperation } = require("../logger.cjs");
const { quoteIdentifier, buildWhereClause } = require("../utils.cjs");

/**
 * Remove uma linha correspondente ao filtro.
 *
 * @param {string} tableName
 * @param {object} filter
 * @returns {Promise<object|null>}
 */
async function deleteOneRow(tableName, filter, database) {
	const quotedTable = quoteIdentifier(tableName);
	const { clause, params } = buildWhereClause(filter);

	const sql = `DELETE FROM ${quotedTable} WHERE ctid IN (SELECT ctid FROM ${quotedTable} ${clause} LIMIT 1) RETURNING *`;
	return runPostgresOperation(
		{ operation: "deleteOneRow", tableName },
		async () => {
			const result = await queryPostgres(sql, params, database);
			return result.rows[0] || null;
		},
	);
}

/**
 * Remove várias linhas correspondentes ao filtro.
 *
 * @param {string} tableName
 * @param {object} filter
 * @returns {Promise<Array<object>>}
 */
async function deleteRows(tableName, filter, database) {
	const quotedTable = quoteIdentifier(tableName);
	const { clause, params } = buildWhereClause(filter);

	const sql = `DELETE FROM ${quotedTable} ${clause} RETURNING *`.trim();
	return runPostgresOperation(
		{ operation: "deleteRows", tableName },
		async () => {
			const result = await queryPostgres(sql, params, database);
			return result.rows;
		},
	);
}

module.exports = {
	deleteOneRow,
	deleteRows,
};
