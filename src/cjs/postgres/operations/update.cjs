const { queryPostgres } = require("../connection.cjs");
const { runPostgresOperation } = require("../logger.cjs");
const { quoteIdentifier, buildWhereClause } = require("../utils.cjs");

/**
 * Prepara cláusula SET parametrizada.
 *
 * @param {object} data
 * @returns {{ setClause: string, params: Array, nextIndex: number }}
 */
function buildSetClause(data) {
	if (!data || typeof data !== "object" || Array.isArray(data)) {
		throw new TypeError("Update data must be an object");
	}

	const entries = Object.entries(data).filter(([, v]) => v !== undefined);
	if (entries.length === 0) {
		throw new Error("Update data must have at least one column");
	}

	const params = [];
	const assignments = entries.map(([col, val], idx) => {
		params.push(val);
		return `${quoteIdentifier(col)} = $${idx + 1}`;
	});

	return {
		setClause: assignments.join(", "),
		params,
		nextIndex: entries.length + 1,
	};
}

/**
 * Atualiza uma linha correspondente ao filtro.
 *
 * @param {string} tableName
 * @param {object} filter
 * @param {object} data
 * @returns {Promise<object|null>}
 */
async function updateOneRow(tableName, filter, data, database) {
	const quotedTable = quoteIdentifier(tableName);
	const { setClause, params, nextIndex } = buildSetClause(data);
	const { clause, params: whereParams } = buildWhereClause(filter, nextIndex);

	const sql = `UPDATE ${quotedTable} SET ${setClause} WHERE ctid IN (SELECT ctid FROM ${quotedTable} ${clause} LIMIT 1) RETURNING *`;
	return runPostgresOperation(
		{ operation: "updateOneRow", tableName },
		async () => {
			const result = await queryPostgres(sql, [...params, ...whereParams], database);
			return result.rows[0] || null;
		},
	);
}

/**
 * Atualiza várias linhas correspondentes ao filtro.
 *
 * @param {string} tableName
 * @param {object} filter
 * @param {object} data
 * @returns {Promise<Array<object>>}
 */
async function updateRows(tableName, filter, data, database) {
	const quotedTable = quoteIdentifier(tableName);
	const { setClause, params, nextIndex } = buildSetClause(data);
	const { clause, params: whereParams } = buildWhereClause(filter, nextIndex);

	const sql = `UPDATE ${quotedTable} SET ${setClause} ${clause} RETURNING *`.trim();
	return runPostgresOperation(
		{ operation: "updateRows", tableName },
		async () => {
			const result = await queryPostgres(sql, [...params, ...whereParams], database);
			return result.rows;
		},
	);
}

/**
 * Insere ou atualiza (UPSERT) uma linha com base em colunas de conflito.
 *
 * @param {string} tableName
 * @param {object} data
 * @param {Array<string>|string} conflictColumns
 * @returns {Promise<object>}
 */
async function upsertRow(tableName, data, conflictColumns = ["id"], database) {
	if (!data || typeof data !== "object" || Array.isArray(data)) {
		throw new TypeError("Data must be an object");
	}

	const entries = Object.entries(data).filter(([, v]) => v !== undefined);
	if (entries.length === 0) {
		throw new Error("Data must have at least one column");
	}

	const conflictList = Array.isArray(conflictColumns)
		? conflictColumns
		: [conflictColumns];

	if (conflictList.length === 0) {
		throw new Error("conflictColumns must have at least one column");
	}

	const quotedTable = quoteIdentifier(tableName);
	const columns = entries.map(([col]) => quoteIdentifier(col));
	const placeholders = entries.map((_, idx) => `$${idx + 1}`);
	const values = entries.map(([, val]) => val);
	const quotedConflicts = conflictList.map(quoteIdentifier);

	const updateAssignments = entries
		.filter(([col]) => !conflictList.includes(col))
		.map(([col]) => {
			const q = quoteIdentifier(col);
			return `${q} = EXCLUDED.${q}`;
		});

	const onConflictAction =
		updateAssignments.length > 0
			? `DO UPDATE SET ${updateAssignments.join(", ")}`
			: "DO NOTHING";

	const sql = `INSERT INTO ${quotedTable} (${columns.join(", ")}) VALUES (${placeholders.join(", ")}) ON CONFLICT (${quotedConflicts.join(", ")}) ${onConflictAction} RETURNING *`;
	return runPostgresOperation(
		{ operation: "upsertRow", tableName },
		async () => {
			const result = await queryPostgres(sql, values, database);
			return result.rows[0] || null;
		},
	);
}

module.exports = {
	updateOneRow,
	updateRows,
	upsertRow,
};
