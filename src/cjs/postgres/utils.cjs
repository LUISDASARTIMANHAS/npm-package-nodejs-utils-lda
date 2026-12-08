const IDENTIFIER_PART_REGEX = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

const OPERATORS = {
	$eq: "=",
	$ne: "!=",
	$gt: ">",
	$gte: ">=",
	$lt: "<",
	$lte: "<=",
	$like: "LIKE",
	$ilike: "ILIKE",
};

/**
 * Valida e escapa um identificador SQL (tabela, schema.tabela ou coluna).
 *
 * @param {string} identifier
 * @returns {string}
 */
function quoteIdentifier(identifier) {
	if (!identifier || typeof identifier !== "string") {
		throw new TypeError("SQL identifier must be a non-empty string");
	}

	const parts = identifier.split(".");
	if (parts.length > 2) {
		throw new Error(`Invalid SQL identifier: ${identifier}`);
	}

	return parts
		.map((part) => {
			if (!IDENTIFIER_PART_REGEX.test(part)) {
				throw new Error(`Invalid SQL identifier: ${identifier}`);
			}
			return `"${part}"`;
		})
		.join(".");
}

/**
 * Resolve o nome completo da tabela com schema opcional.
 *
 * @param {string} table
 * @param {string} [schema]
 * @returns {string}
 */
function resolveTableName(table, schema) {
	if (!table || typeof table !== "string") {
		throw new TypeError("Table name must be a non-empty string");
	}

	if (schema && !table.includes(".")) {
		return `${schema}.${table}`;
	}

	return table;
}

/**
 * Constrói cláusula WHERE parametrizada a partir de um objeto de filtro.
 *
 * @param {object} [filter={}]
 * @param {number} [startIndex=1]
 * @returns {{ clause: string, params: Array, nextIndex: number }}
 */
function buildWhereClause(filter = {}, startIndex = 1) {
	if (!filter || typeof filter !== "object" || Array.isArray(filter)) {
		throw new TypeError("Filter must be an object");
	}

	const entries = Object.entries(filter);
	if (entries.length === 0) {
		return { clause: "", params: [], nextIndex: startIndex };
	}

	const conditions = [];
	const params = [];
	let paramIndex = startIndex;

	for (const [column, value] of entries) {
		const quotedCol = quoteIdentifier(column);

		if (value === null) {
			conditions.push(`${quotedCol} IS NULL`);
			continue;
		}

		if (
			value &&
			typeof value === "object" &&
			!Array.isArray(value) &&
			!(value instanceof Date) &&
			!Buffer.isBuffer(value)
		) {
			const opEntries = Object.entries(value);
			if (opEntries.length === 0) {
				throw new Error(`Empty operator object for column: ${column}`);
			}

			for (const [op, opValue] of opEntries) {
				if (op === "$isNull") {
					conditions.push(opValue ? `${quotedCol} IS NULL` : `${quotedCol} IS NOT NULL`);
				} else if (op === "$in" || op === "$nin") {
					if (!Array.isArray(opValue)) {
						throw new TypeError(`Operator ${op} expects an array for column ${column}`);
					}
					if (opValue.length === 0) {
						conditions.push(op === "$in" ? "FALSE" : "TRUE");
					} else {
						const placeholders = opValue.map(() => `$${paramIndex++}`);
						params.push(...opValue);
						const keyword = op === "$in" ? "IN" : "NOT IN";
						conditions.push(`${quotedCol} ${keyword} (${placeholders.join(", ")})`);
					}
				} else if (OPERATORS[op]) {
					if (opValue === null) {
						conditions.push(
							op === "$ne" ? `${quotedCol} IS NOT NULL` : `${quotedCol} IS NULL`,
						);
					} else {
						conditions.push(`${quotedCol} ${OPERATORS[op]} $${paramIndex++}`);
						params.push(opValue);
					}
				} else {
					throw new Error(`Unsupported filter operator: ${op}`);
				}
			}
			continue;
		}

		if (value !== undefined) {
			conditions.push(`${quotedCol} = $${paramIndex++}`);
			params.push(value);
		}
	}

	if (conditions.length === 0) {
		return { clause: "", params: [], nextIndex: startIndex };
	}

	return {
		clause: `WHERE ${conditions.join(" AND ")}`,
		params,
		nextIndex: paramIndex,
	};
}

/**
 * Constrói cláusula ORDER BY segura.
 *
 * @param {string|Array<string>|object} [orderBy]
 * @returns {string}
 */
function buildOrderByClause(orderBy) {
	if (!orderBy) return "";

	if (typeof orderBy === "string") {
		const trimmed = orderBy.trim();
		const [col, dir = "ASC"] = trimmed.split(/\s+/);
		const direction = dir.toUpperCase() === "DESC" ? "DESC" : "ASC";
		return `ORDER BY ${quoteIdentifier(col)} ${direction}`;
	}

	if (Array.isArray(orderBy)) {
		if (orderBy.length === 0) return "";
		const parts = orderBy.map((item) => {
			if (typeof item === "string") {
				const [col, dir = "ASC"] = item.trim().split(/\s+/);
				const direction = dir.toUpperCase() === "DESC" ? "DESC" : "ASC";
				return `${quoteIdentifier(col)} ${direction}`;
			}
			const direction =
				String(item.direction || "ASC").toUpperCase() === "DESC" ? "DESC" : "ASC";
			return `${quoteIdentifier(item.column)} ${direction}`;
		});
		return `ORDER BY ${parts.join(", ")}`;
	}

	if (typeof orderBy === "object") {
		const direction =
			String(orderBy.direction || "ASC").toUpperCase() === "DESC" ? "DESC" : "ASC";
		return `ORDER BY ${quoteIdentifier(orderBy.column)} ${direction}`;
	}

	return "";
}

module.exports = {
	quoteIdentifier,
	resolveTableName,
	buildWhereClause,
	buildOrderByClause,
};
