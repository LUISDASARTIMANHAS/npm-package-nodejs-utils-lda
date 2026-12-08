const { getCollection } = require("../collection.cjs");
const { runMongoOperation } = require("../logger.cjs");

/**
 * Executa aggregate pipeline.
 *
 * @param {string} databaseName
 * @param {string} collectionName
 * @param {Array<object>} pipeline
 * @param {object} [options={}]
 * @returns {Promise<Array>}
 */
async function aggregateDocuments(
	databaseName,
	collectionName,
	pipeline = [],
	options = {},
) {
	return runMongoOperation(
		{
			operation: "aggregateDocuments",
			databaseName,
			collectionName,
			meta: `stages=${pipeline.length}`,
		},
		async () => {
			const collection = await getCollection(databaseName, collectionName);
			return collection.aggregate(pipeline, options).toArray();
		},
	);
}

module.exports = {
	aggregateDocuments,
};
