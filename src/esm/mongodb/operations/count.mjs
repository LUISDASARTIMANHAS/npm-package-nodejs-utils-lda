import { getCollection } from "../collection.mjs";
import { runMongoOperation } from "../logger.mjs";

/**
 * Conta documentos.
 *
 * @param {string} databaseName
 * @param {string} collectionName
 * @param {object} [query={}]
 * @returns {Promise<number>}
 */
export async function countDocuments(databaseName, collectionName, query = {}) {
	return runMongoOperation(
		{ operation: "countDocuments", databaseName, collectionName },
		async () => {
			const collection = await getCollection(databaseName, collectionName);
			return collection.countDocuments(query);
		},
	);
}
