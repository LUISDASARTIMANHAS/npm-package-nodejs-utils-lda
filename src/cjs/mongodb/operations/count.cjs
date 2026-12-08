const { getCollection } = require("../collection.cjs");
const { runMongoOperation } = require("../logger.cjs");

/**
 * Conta documentos.
 *
 * @param {string} databaseName
 * @param {string} collectionName
 * @param {object} [query={}]
 * @returns {Promise<number>}
 */
async function countDocuments(databaseName, collectionName, query = {}) {
	return runMongoOperation(
		{ operation: "countDocuments", databaseName, collectionName },
		async () => {
			const collection = await getCollection(databaseName, collectionName);
			return collection.countDocuments(query);
		},
	);
}

module.exports = {
	countDocuments,
};
