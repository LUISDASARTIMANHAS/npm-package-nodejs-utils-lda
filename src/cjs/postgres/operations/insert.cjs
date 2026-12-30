const { queryPostgres } = require("../connection.cjs");
const { runPostgresOperation } = require("../logger.cjs");
const { quoteIdentifier } = require("../utils.cjs");

/**
 * Insere uma linha em uma tabela PostgreSQL.
 *
 * @param {string} tableName
 * @param {object} data
 * @returns {Promise<object>}
 */
async function insertRow(tableName, data, database) {
	if (!data || typeof data !== "object" || Array.isArray(data)) {
		throw new TypeError("Data must be an object");
	}

	const entries = Object.entries(data).filter(([, v]) => v !== undefined);
	if (entries.length === 0) {
		throw new Error("Data must have at least one column");
	}

	const quotedTable = quoteIdentifier(tableName);
	const columns = entries.map(([col]) => quoteIdentifier(col));
	const placeholders = entries.map((_, idx) => `$${idx + 1}`);
	const values = entries.map(([, val]) => val);

	const sql = `INSERT INTO ${quotedTable} (${columns.join(", ")}) VALUES (${placeholders.join(", ")}) RETURNING *`;
	return runPostgresOperation(
		{ operation: "insertRow", tableName },
		async () => {
			const result = await queryPostgres(sql, values, database);
			return result.rows[0];
		},
	);
}

/**
 * Insere várias linhas em uma tabela PostgreSQL.
 *
 * @param {string} tableName
 * @param {Array<object>} data
 * @returns {Promise<Array<object>>}
 */
async function insertManyRows(tableName, data, database) {
	if (!Array.isArray(data)) {
		throw new TypeError("Data must be an array");
	}

	if (data.length === 0) {
		return [];
	}

	const columns = Object.keys(data[0]).filter((key) => data[0][key] !== undefined);
	if (columns.length === 0) {
		throw new Error("Data items must have at least one column");
	}

	const quotedTable = quoteIdentifier(tableName);
	const quotedColumns = columns.map(quoteIdentifier);

	const values = [];
	const rowPlaceholders = [];
	let paramIdx = 1;

	for (const row of data) {
		if (!row || typeof row !== "object" || Array.isArray(row)) {
			throw new TypeError("Each item in data must be an object");
		}
		const placeholders = columns.map((col) => {
			values.push(row[col] === undefined ? null : row[col]);
			return `$${paramIdx++}`;
		});
		rowPlaceholders.push(`(${placeholders.join(", ")})`);
	}

	const sql = `INSERT INTO ${quotedTable} (${quotedColumns.join(", ")}) VALUES ${rowPlaceholders.join(", ")} RETURNING *`;
	return runPostgresOperation(
		{ operation: "insertManyRows", tableName, meta: `count=${data.length}` },
		async () => {
			const result = await queryPostgres(sql, values, database);
			return result.rows;
		},
	);
}

module.exports = {
	insertRow,
	insertManyRows,
};
