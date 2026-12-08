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
 * @param {Object|string} options Configurações do repository ou nome da tabela.
 * @param {string} options.table Nome da tabela.
 * @param {string} [options.schema] Nome do schema (ex: "public").
 * @param {string} [options.idColumn="id"] Nome da coluna de chave primária.
 *
 * @returns {Object}
 */
function createPostgresRepository(options) {
	const config =
		typeof options === "string"
			? { table: options, idColumn: "id" }
			: options || {};

	const { table, schema, idColumn = "id" } = config;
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
			return findRows(tableName, filter, queryOptions);
		},

		/**
		 * Busca um registro.
		 *
		 * @param {Object} [filter={}] Filtro de colunas/operadores.
		 * @param {Object} [queryOptions={}] Opções (columns, orderBy).
		 * @returns {Promise<Object|null>}
		 */
		findOne(filter = {}, queryOptions = {}) {
			return findOneRow(tableName, filter, queryOptions);
		},

		/**
		 * Busca um registro pela chave primária.
		 *
		 * @param {string|number} id Valor da chave primária.
		 * @returns {Promise<Object|null>}
		 */
		findById(id) {
			return findRowById(tableName, id, idColumn);
		},

		/**
		 * Insere um registro.
		 *
		 * @param {Object} data Dados do registro.
		 * @returns {Promise<Object>}
		 */
		insert(data) {
			return insertRow(tableName, data);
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
				return upsertRow(tableName, data, [idColumn]);
			}

			return insertRow(tableName, data);
		},

		/**
		 * Insere vários registros.
		 *
		 * @param {Array<Object>} [data=[]] Lista de registros.
		 * @returns {Promise<Array<Object>>}
		 */
		insertMany(data = []) {
			return insertManyRows(tableName, data);
		},

		/**
		 * Atualiza um registro.
		 *
		 * @param {Object} filter Filtro.
		 * @param {Object} data Dados novos.
		 * @returns {Promise<Object|null>}
		 */
		update(filter, data) {
			return updateOneRow(tableName, filter, data);
		},

		/**
		 * Atualiza vários registros.
		 *
		 * @param {Object} filter Filtro.
		 * @param {Object} data Dados novos.
		 * @returns {Promise<Array<Object>>}
		 */
		updateMany(filter, data) {
			return updateRows(tableName, filter, data);
		},

		/**
		 * Insere ou atualiza com base em colunas de conflito.
		 *
		 * @param {Object} data Dados do registro.
		 * @param {Array<string>|string} [conflictColumns=[idColumn]] Colunas de conflito.
		 * @returns {Promise<Object>}
		 */
		upsert(data, conflictColumns = [idColumn]) {
			return upsertRow(tableName, data, conflictColumns);
		},

		/**
		 * Remove um registro.
		 *
		 * @param {Object} filter Filtro.
		 * @returns {Promise<Object|null>}
		 */
		delete(filter) {
			return deleteOneRow(tableName, filter);
		},

		/**
		 * Remove um registro pela chave primária.
		 *
		 * @param {string|number} id Valor da chave primária.
		 * @returns {Promise<Object|null>}
		 */
		deleteById(id) {
			return deleteOneRow(tableName, { [idColumn]: id });
		},

		/**
		 * Remove vários registros.
		 *
		 * @param {Object} filter Filtro.
		 * @returns {Promise<Array<Object>>}
		 */
		deleteMany(filter) {
			return deleteRows(tableName, filter);
		},

		/**
		 * Conta registros.
		 *
		 * @param {Object} [filter={}] Filtro.
		 * @returns {Promise<number>}
		 */
		count(filter = {}) {
			return countRows(tableName, filter);
		},

		/**
		 * Verifica existência de registro.
		 *
		 * @param {Object} [filter={}] Filtro.
		 * @returns {Promise<boolean>}
		 */
		exists(filter = {}) {
			return existsRow(tableName, filter);
		},

		/**
		 * Executa uma query SQL parametrizada diretamente.
		 *
		 * @param {string} text Query SQL.
		 * @param {Array} [params=[]] Parâmetros.
		 * @returns {Promise<import("pg").QueryResult>}
		 */
		query(text, params = []) {
			return queryPostgres(text, params);
		},
	};
}

module.exports = {
	createPostgresRepository,
};
