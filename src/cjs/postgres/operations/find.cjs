const { queryPostgres } = require("../connection.cjs");
const { runPostgresOperation } = require("../logger.cjs");
const {
	quoteIdentifier,
	buildWhereClause,
	buildOrderByClause,
} = require("../utils.cjs");

/**
 * Busca várias linhas em uma tabela PostgreSQL.
 *
 * @param {string} tableName
 * @param {object} [filter={}]
 * @param {object} [options={}]
 * @param {Array<string>|string} [options.columns]
 * @param {string|Array|object} [options.orderBy]
 * @param {number} [options.limit]
 * @param {number} [options.offset]
 * @returns {Promise<Array<object>>}
 */
async function findRows(tableName, filter = {}, options = {}, database) {
	const quotedTable = quoteIdentifier(tableName);

	let selectCols = "*";
	if (Array.isArray(options.columns) && options.columns.length > 0) {
		selectCols = options.columns.map(quoteIdentifier).join(", ");
	}

	const { clause, params, nextIndex } = buildWhereClause(filter);
	const orderClause = buildOrderByClause(options.orderBy);

	const parts = [`SELECT ${selectCols} FROM ${quotedTable}`];
	if (clause) parts.push(clause);
	if (orderClause) parts.push(orderClause);

	let paramIdx = nextIndex;
	if (Number.isInteger(options.limit) && options.limit >= 0) {
		parts.push(`LIMIT $${paramIdx++}`);
		params.push(options.limit);
	}
	if (Number.isInteger(options.offset) && options.offset >= 0) {
		parts.push(`OFFSET $${paramIdx++}`);
		params.push(options.offset);
	}

	return runPostgresOperation(
		{ operation: "findRows", tableName },
		async () => {
			const result = await queryPostgres(parts.join(" "), params, database);
			return result.rows;
		},
	);
}

/**
 * Busca uma linha em uma tabela PostgreSQL.
 *
 * @param {string} tableName
 * @param {object} [filter={}]
 * @param {object} [options={}]
 * @returns {Promise<object|null>}
 */
async function findOneRow(tableName, filter = {}, options = {}, database) {
	const rows = await findRows(tableName, filter, {
		...options,
		limit: 1,
	}, database);
	return rows[0] || null;
}

/**
 * Busca uma linha pelo ID.
 *
 * @param {string} tableName
 * @param {string|number} id
 * @param {string} [idColumn="id"]
 * @returns {Promise<object|null>}
 */
async function findRowById(tableName, id, idColumn = "id", database) {
	if (id === undefined || id === null) {
		throw new TypeError("id is required");
	}
	return findOneRow(tableName, { [idColumn]: id }, {}, database);
}

module.exports = {
	findRows,
	findOneRow,
	findRowById,
};
