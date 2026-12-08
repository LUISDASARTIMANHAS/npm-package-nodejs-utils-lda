const { getCollection } = require("../collection.cjs");
const { runMongoOperation } = require("../logger.cjs");

/**
 * Remove um documento.
 *
 * @param {string} databaseName
 * @param {string} collectionName
 * @param {object} filter
 * @returns {Promise<object>}
 */
async function deleteOneDocument(databaseName, collectionName, filter) {
	return runMongoOperation(
		{ operation: "deleteOneDocument", databaseName, collectionName },
		async () => {
			const collection = await getCollection(databaseName, collectionName);
			return collection.deleteOne(filter);
		},
	);
}

/**
 * Remove vários documentos.
 *
 * @param {string} databaseName
 * @param {string} collectionName
 * @param {object} filter
 * @returns {Promise<object>}
 */
async function deleteManyDocuments(databaseName, collectionName, filter) {
	return runMongoOperation(
		{ operation: "deleteManyDocuments", databaseName, collectionName },
		async () => {
			const collection = await getCollection(databaseName, collectionName);
			return collection.deleteMany(filter);
		},
	);
}

module.exports = {
	deleteOneDocument,
	deleteManyDocuments,
};
