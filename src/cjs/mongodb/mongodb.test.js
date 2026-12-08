const mockLog = jest.fn();
const mockLogError = jest.fn();

const mockConnect = jest.fn();
const mockClose = jest.fn();
const mockFindToArray = jest.fn();
const mockInsertOne = jest.fn();

const mockCollection = {
	find: jest.fn(() => ({ toArray: mockFindToArray })),
	insertOne: mockInsertOne,
};

const mockClient = {
	connect: mockConnect,
	close: mockClose,
	db: jest.fn(() => ({
		collection: jest.fn(() => mockCollection),
	})),
};

jest.mock("../logger/index.cjs", () => ({
	log: mockLog,
	logError: mockLogError,
}));

jest.mock("mongodb", () => ({
	MongoClient: jest.fn(() => mockClient),
	ServerApiVersion: { v1: "1" },
}));

describe("MongoDB logging", () => {
	beforeEach(() => {
		jest.resetModules();
		jest.clearAllMocks();
		delete process.env.MONGO_CONNECTION_STRING;
	});

	test("logs detailed DNS/connection errors such as querySrv ECONNREFUSED", async () => {
		process.env.MONGO_CONNECTION_STRING = "mongodb+srv://user:pass@cluster0.fhoya.mongodb.net/app";
		const srvErr = Object.assign(
			new Error("querySrv ECONNREFUSED _mongodb._tcp.cluster0.fhoya.mongodb.net"),
			{
				code: "ECONNREFUSED",
				syscall: "querySrv",
				hostname: "_mongodb._tcp.cluster0.fhoya.mongodb.net",
			},
		);
		mockConnect.mockRejectedValueOnce(srvErr);

		const { findDocuments } = require("./operations/find.cjs");

		await expect(findDocuments("app", "mods", {})).rejects.toThrow("ECONNREFUSED");

		expect(mockLogError).toHaveBeenCalledWith(
			expect.stringContaining("[MONGODB] [connectMongo] Falha ao conectar ao MongoDB:"),
			"mongodb.log",
		);
		expect(mockLogError).toHaveBeenCalledWith(
			expect.stringContaining("code=ECONNREFUSED | syscall=querySrv | hostname=_mongodb._tcp.cluster0.fhoya.mongodb.net"),
			"mongodb.log",
		);
		expect(mockLogError).toHaveBeenCalledWith(
			expect.stringContaining("[MONGODB] [findDocuments] Falha em db=app collection=mods"),
			"mongodb.log",
		);
	});

	test("logs operation name, database, collection, and duration on success", async () => {
		process.env.MONGO_CONNECTION_STRING = "mongodb://localhost:27017/app";
		mockConnect.mockResolvedValueOnce(undefined);
		mockInsertOne.mockResolvedValueOnce({ insertedId: "123" });

		const { insertDocument } = require("./operations/insert.cjs");
		const result = await insertDocument("app", "mods", { name: "ModA" });

		expect(result).toEqual({ insertedId: "123" });
		expect(mockLog).toHaveBeenCalledWith(
			expect.stringContaining("[MONGODB] [insertDocument] db=app collection=mods"),
			"mongodb.log",
		);
	});
});
