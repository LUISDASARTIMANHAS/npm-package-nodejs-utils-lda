require("dotenv/config");

const {
	MongoClient,
	ServerApiVersion,
} = require("mongodb");
const { log, logError } = require("../logger/index.cjs");
const { MONGO_LOG_FILE, formatMongoError } = require("./logger.cjs");

let client = null;

/**
 * Conecta ao MongoDB reutilizando pool.
 *
 * @param {string} [connectionString]
 * @returns {Promise<MongoClient>}
 */
async function connectMongo(connectionString) {
	if (client) {
		return client;
	}

	const uri =
		connectionString ||
		process.env.MONGO_CONNECTION_STRING;

	if (!uri) {
		const err = new Error("MONGO_CONNECTION_STRING not defined");
		logError(`[MONGODB] [connectMongo] Falha de configuração: ${err.message}`, MONGO_LOG_FILE);
		throw err;
	}

	const newClient = new MongoClient(uri, {
		serverApi: {
			version: ServerApiVersion.v1,
			strict: true,
			deprecationErrors: true,
		},

		maxPoolSize: 30,
		minPoolSize: 10,

		retryWrites: true,

		connectTimeoutMS: 60000,
		socketTimeoutMS: 60000,
		serverSelectionTimeoutMS: 60000,
		family: 4, // Use IPv4, skip trying IPv6
	});

	log("[MONGODB] [connectMongo] Conectando ao servidor MongoDB...", MONGO_LOG_FILE);

	try {
		await newClient.connect();
		client = newClient;
		log("[MONGODB] [connectMongo] MongoDB conectado com sucesso", MONGO_LOG_FILE);
		return client;
	} catch (error) {
		logError(
			`[MONGODB] [connectMongo] Falha ao conectar ao MongoDB: ${formatMongoError(error)}`,
			MONGO_LOG_FILE,
		);
		throw error;
	}
}

/**
 * Fecha conexão MongoDB.
 *
 * @returns {Promise<void>}
 */
async function closeMongo() {
	if (!client) return;

	await client.close();

	client = null;

	log("[MONGODB] [closeMongo] MongoDB desconectado", MONGO_LOG_FILE);
}

module.exports = {
	connectMongo,
	closeMongo,
};