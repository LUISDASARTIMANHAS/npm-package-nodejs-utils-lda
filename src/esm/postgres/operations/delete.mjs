import { queryPostgres } from "../connection.mjs";
import { runPostgresOperation } from "../logger.mjs";
import { quoteIdentifier, buildWhereClause } from "../utils.mjs";

/**
 * Remove uma linha correspondente ao filtro.
 *
 * @param {string} tableName
 * @param {object} filter
 * @returns {Promise<object|null>}
 */
export async function deleteOneRow(tableName, filter, database) {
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
export async function deleteRows(tableName, filter, database) {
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
