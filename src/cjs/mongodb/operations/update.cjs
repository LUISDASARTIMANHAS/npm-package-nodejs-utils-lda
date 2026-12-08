const { getCollection } = require("../collection.cjs");
const { runMongoOperation } = require("../logger.cjs");

/**
 * Atualiza um documento.
 *
 * @param {string} databaseName
 * @param {string} collectionName
 * @param {object} filter
 * @param {object} update
 * @param {object} [options={}]
 * @returns {Promise<object>}
 */
async function updateOneDocument(
	databaseName,
	collectionName,
	filter,
	update,
	options = {},
) {
	return runMongoOperation(
		{ operation: "updateOneDocument", databaseName, collectionName },
		async () => {
			const collection = await getCollection(databaseName, collectionName);
			return collection.updateOne(filter, update, options);
		},
	);
}

/**
 * Atualiza vários documentos.
 *
 * @param {string} databaseName
 * @param {string} collectionName
 * @param {object} filter
 * @param {object} update
 * @param {object} [options={}]
 * @returns {Promise<object>}
 */
async function updateManyDocuments(
	databaseName,
	collectionName,
	filter,
	update,
	options = {},
) {
	return runMongoOperation(
		{ operation: "updateManyDocuments", databaseName, collectionName },
		async () => {
			const collection = await getCollection(databaseName, collectionName);
			return collection.updateMany(filter, update, options);
		},
	);
}

module.exports = {
	updateOneDocument,
	updateManyDocuments,
};
