const { queryPostgres } = require("./connection.cjs");
const { countRows } = require("./operations/count.cjs");
const { deleteOneRow, deleteRows } = require("./operations/delete.cjs");
const { existsRow } = require("./operations/exists.cjs");
const { findRows, findOneRow, findRowById } = require("./operations/find.cjs");
const { insertRow, insertManyRows } = require("./operations/insert.cjs");
const { updateOneRow, updateRows, upsertRow } = require("./operations/update.cjs");
const { resolveTableName } = require("./utils.cjs");

/**
 * Cria um repository PostgreSQL no estilo Hibernate/ORM.
 *
 * @param {Object|string} config Configuração do repository ou nome da tabela (compatibilidade).
 * @param {string} [config.database] Nome do banco PostgreSQL.
 * @param {string} [config.table] Nome da tabela.
 * @param {string} [config.schema="public"] Nome do schema.
 * @param {string} [config.idColumn="id"] Nome da coluna de chave primária.
 * @param {string} [legacySchema="public"] Schema na assinatura posicional antiga.
 * @param {string} [legacyIdColumn="id"] Coluna ID na assinatura posicional antiga.
 *
 * @returns {Object}
 */
function createPostgresRepository(
	config,
	legacySchema = "public",
	legacyIdColumn = "id",
) {
	let database;
	let table;
	let schema;
	let idColumn;

	if (typeof config === "string") {
		table = config;
		schema = legacySchema;
		idColumn = legacyIdColumn;
	} else if (config && typeof config === "object" && !Array.isArray(config)) {
		({ database, table, schema = "public", idColumn = "id" } = config);
	} else {
		throw new TypeError("Repository config must be an object or table name");
	}

	if (database !== undefined && (typeof database !== "string" || !database.trim())) {
		throw new TypeError("Database name must be a non-empty string");
	}

	const tableName = resolveTableName(table, schema);

	return {
		/**
		 * Busca registros.
		 *
		 * @param {Object} [filter={}] Filtro de colunas/operadores.
		 * @param {Object} [queryOptions={}] Opções (columns, orderBy, limit, offset).
		 * @returns {Promise<Array<Object>>}
		 */
		find(filter = {}, queryOptions = {}) {
			return findRows(tableName, filter, queryOptions, database);
		},

		/**
		 * Busca um registro.
		 *
		 * @param {Object} [filter={}] Filtro de colunas/operadores.
		 * @param {Object} [queryOptions={}] Opções (columns, orderBy).
		 * @returns {Promise<Object|null>}
		 */
		findOne(filter = {}, queryOptions = {}) {
			return findOneRow(tableName, filter, queryOptions, database);
		},

		/**
		 * Busca um registro pela chave primária.
		 *
		 * @param {string|number} id Valor da chave primária.
		 * @returns {Promise<Object|null>}
		 */
		findById(id) {
			return findRowById(tableName, id, idColumn, database);
		},

		/**
		 * Insere um registro.
		 *
		 * @param {Object} data Dados do registro.
		 * @returns {Promise<Object>}
		 */
		insert(data) {
			return insertRow(tableName, data, database);
		},

		/**
		 * Insere ou atualiza um registro (estilo Hibernate save).
		 * Se a chave primária estiver presente em data, faz upsert.
		 *
		 * @param {Object} data Dados do registro.
		 * @returns {Promise<Object>}
		 */
		save(data) {
			if (!data || typeof data !== "object" || Array.isArray(data)) {
				throw new TypeError("Data must be an object");
			}

			if (data[idColumn] !== undefined && data[idColumn] !== null) {
				return upsertRow(tableName, data, [idColumn], database);
			}

			return insertRow(tableName, data, database);
		},

		/**
		 * Insere vários registros.
		 *
		 * @param {Array<Object>} [data=[]] Lista de registros.
		 * @returns {Promise<Array<Object>>}
		 */
		insertMany(data = []) {
			return insertManyRows(tableName, data, database);
		},

		/**
		 * Atualiza um registro.
		 *
		 * @param {Object} filter Filtro.
		 * @param {Object} data Dados novos.
		 * @returns {Promise<Object|null>}
		 */
		update(filter, data) {
			return updateOneRow(tableName, filter, data, database);
		},

		/**
		 * Atualiza vários registros.
		 *
		 * @param {Object} filter Filtro.
		 * @param {Object} data Dados novos.
		 * @returns {Promise<Array<Object>>}
		 */
		updateMany(filter, data) {
			return updateRows(tableName, filter, data, database);
		},

		/**
		 * Insere ou atualiza com base em colunas de conflito.
		 *
		 * @param {Object} data Dados do registro.
		 * @param {Array<string>|string} [conflictColumns=[idColumn]] Colunas de conflito.
		 * @returns {Promise<Object>}
		 */
		upsert(data, conflictColumns = [idColumn]) {
			return upsertRow(tableName, data, conflictColumns, database);
		},

		/**
		 * Remove um registro.
		 *
		 * @param {Object} filter Filtro.
		 * @returns {Promise<Object|null>}
		 */
		delete(filter) {
			return deleteOneRow(tableName, filter, database);
		},

		/**
		 * Remove um registro pela chave primária.
		 *
		 * @param {string|number} id Valor da chave primária.
		 * @returns {Promise<Object|null>}
		 */
		deleteById(id) {
			return deleteOneRow(tableName, { [idColumn]: id }, database);
		},

		/**
		 * Remove vários registros.
		 *
		 * @param {Object} filter Filtro.
		 * @returns {Promise<Array<Object>>}
		 */
		deleteMany(filter) {
			return deleteRows(tableName, filter, database);
		},

		/**
		 * Conta registros.
		 *
		 * @param {Object} [filter={}] Filtro.
		 * @returns {Promise<number>}
		 */
		count(filter = {}) {
			return countRows(tableName, filter, database);
		},

		/**
		 * Verifica existência de registro.
		 *
		 * @param {Object} [filter={}] Filtro.
		 * @returns {Promise<boolean>}
		 */
		exists(filter = {}) {
			return existsRow(tableName, filter, database);
		},

		/**
		 * Executa uma query SQL parametrizada diretamente.
		 *
		 * @param {string} text Query SQL.
		 * @param {Array} [params=[]] Parâmetros.
		 * @returns {Promise<import("pg").QueryResult>}
		 */
		query(text, params = []) {
			return queryPostgres(text, params, database);
		},
	};
}

module.exports = {
	createPostgresRepository,
};
