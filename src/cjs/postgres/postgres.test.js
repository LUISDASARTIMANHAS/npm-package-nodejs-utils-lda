const mockClientQuery = jest.fn();
const mockClientRelease = jest.fn();
const mockPoolQuery = jest.fn();
const mockPoolConnect = jest.fn();
const mockPoolEnd = jest.fn();

const mockPoolInstance = {
	query: mockPoolQuery,
	connect: mockPoolConnect,
	end: mockPoolEnd,
};

const MockPool = jest.fn(() => mockPoolInstance);

jest.mock("pg", () => ({
	Pool: MockPool,
}));

jest.mock("node-fetch", () => ({
	default: jest.fn(),
}));

const mockPgLog = jest.fn();
const mockPgLogError = jest.fn();

jest.mock("../logger/index.cjs", () => ({
	log: mockPgLog,
	logError: mockPgLogError,
}));

describe("PostgreSQL module", () => {
	beforeEach(() => {
		jest.resetModules();
		jest.clearAllMocks();
		delete global.connection;
		delete process.env.POSTGRES_CONNECTION_STRING;
		delete process.env.DATABASE_URL;
		delete process.env.CONNECTION_STRING;

		mockPoolConnect.mockResolvedValue({
			query: mockClientQuery,
			release: mockClientRelease,
		});
		mockClientQuery.mockResolvedValue({ rows: [{ now: new Date() }] });
		mockPoolEnd.mockResolvedValue(undefined);
	});

	test("connectPostgres connects using CONNECTION_STRING, runs SELECT NOW(), and reuses pool", async () => {
		process.env.CONNECTION_STRING = "postgres://demo:demo@pinguinho.ddns.net:5432/testdb";
		const { connectPostgres, closePostgres } = require("./connection.cjs");

		const pool1 = await connectPostgres();
		const pool2 = await connectPostgres();

		expect(pool1).toBe(mockPoolInstance);
		expect(pool2).toBe(mockPoolInstance);
		expect(MockPool).toHaveBeenCalledTimes(1);
		expect(MockPool).toHaveBeenCalledWith(
			expect.objectContaining({
				connectionString: "postgres://demo:demo@pinguinho.ddns.net:5432/testdb",
			}),
		);
		expect(mockClientQuery).toHaveBeenCalledWith("SELECT NOW()");
		expect(mockClientRelease).toHaveBeenCalledTimes(1);
		expect(global.connection).toBe(mockPoolInstance);

		await closePostgres();
		expect(mockPoolEnd).toHaveBeenCalledTimes(1);
		expect(global.connection).toBeUndefined();
	});

	test("connectPostgres throws when no connection string is defined", async () => {
		const { connectPostgres } = require("./connection.cjs");

		await expect(connectPostgres()).rejects.toThrow(
			"POSTGRES_CONNECTION_STRING, DATABASE_URL or CONNECTION_STRING not defined",
		);
	});

	test("withPostgresTransaction commits on success and rolls back on error", async () => {
		process.env.POSTGRES_CONNECTION_STRING = "postgres://demo:demo@pinguinho.ddns.net:5432/db";
		const { withPostgresTransaction } = require("./connection.cjs");

		const result = await withPostgresTransaction(async (client) => {
			await client.query("INSERT INTO users (name) VALUES ($1)", ["Alice"]);
			return "ok";
		});

		expect(result).toBe("ok");
		expect(mockClientQuery).toHaveBeenCalledWith("BEGIN");
		expect(mockClientQuery).toHaveBeenCalledWith("COMMIT");
		expect(mockClientRelease).toHaveBeenCalled();

		mockClientQuery.mockClear();
		mockClientRelease.mockClear();

		await expect(
			withPostgresTransaction(async () => {
				throw new Error("boom");
			}),
		).rejects.toThrow("boom");

		expect(mockClientQuery).toHaveBeenCalledWith("BEGIN");
		expect(mockClientQuery).toHaveBeenCalledWith("ROLLBACK");
		expect(mockClientRelease).toHaveBeenCalledTimes(1);
	});

	test("utils quoteIdentifier prevents SQL injection and buildWhereClause builds parameterized SQL", () => {
		const { quoteIdentifier, buildWhereClause } = require("./utils.cjs");

		expect(quoteIdentifier("users")).toBe('"users"');
		expect(quoteIdentifier("public.users")).toBe('"public"."users"');
		expect(() => quoteIdentifier("users; DROP TABLE users--")).toThrow(
			"Invalid SQL identifier",
		);

		const where = buildWhereClause({
			active: true,
			deleted_at: null,
			age: { $gte: 18 },
			role: { $in: ["admin", "editor"] },
			name: { $ilike: "%luis%" },
		});

		expect(where.clause).toBe(
			'WHERE "active" = $1 AND "deleted_at" IS NULL AND "age" >= $2 AND "role" IN ($3, $4) AND "name" ILIKE $5',
		);
		expect(where.params).toEqual([true, 18, "admin", "editor", "%luis%"]);
	});

	test("createPostgresRepository performs Hibernate-like CRUD operations", async () => {
		process.env.DATABASE_URL = "postgres://demo:demo@pinguinho.ddns.net:5432/db";
		const { createPostgresRepository } = require("./createRepository.cjs");

		const usersRepo = createPostgresRepository("users", "public", "id");

		// find
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: 1, name: "Luis" }] });
		const found = await usersRepo.find(
			{ active: true },
			{ columns: ["id", "name"], orderBy: "id DESC", limit: 10, offset: 0 },
		);
		expect(found).toEqual([{ id: 1, name: "Luis" }]);
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'SELECT "id", "name" FROM "public"."users" WHERE "active" = $1 ORDER BY "id" DESC LIMIT $2 OFFSET $3',
			[true, 10, 0],
		);

		// findById
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: 1, name: "Luis" }] });
		const byId = await usersRepo.findById(1);
		expect(byId).toEqual({ id: 1, name: "Luis" });
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'SELECT * FROM "public"."users" WHERE "id" = $1 LIMIT $2',
			[1, 1],
		);

		// save (insert when no id)
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: 2, name: "Ana" }] });
		const inserted = await usersRepo.save({ name: "Ana" });
		expect(inserted).toEqual({ id: 2, name: "Ana" });
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'INSERT INTO "public"."users" ("name") VALUES ($1) RETURNING *',
			["Ana"],
		);

		// save (upsert when id present)
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: 2, name: "Ana Silva" }] });
		const upserted = await usersRepo.save({ id: 2, name: "Ana Silva" });
		expect(upserted).toEqual({ id: 2, name: "Ana Silva" });
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'INSERT INTO "public"."users" ("id", "name") VALUES ($1, $2) ON CONFLICT ("id") DO UPDATE SET "name" = EXCLUDED."name" RETURNING *',
			[2, "Ana Silva"],
		);

		// update
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: 2, name: "Ana Updated" }] });
		const updated = await usersRepo.update({ id: 2 }, { name: "Ana Updated" });
		expect(updated).toEqual({ id: 2, name: "Ana Updated" });
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'UPDATE "public"."users" SET "name" = $1 WHERE ctid IN (SELECT ctid FROM "public"."users" WHERE "id" = $2 LIMIT 1) RETURNING *',
			["Ana Updated", 2],
		);

		// count
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ total: 5 }] });
		const total = await usersRepo.count({ active: true });
		expect(total).toBe(5);
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'SELECT COUNT(*)::int AS total FROM "public"."users" WHERE "active" = $1',
			[true],
		);

		// exists
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ exists: true }] });
		const exists = await usersRepo.exists({ id: 2 });
		expect(exists).toBe(true);
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'SELECT EXISTS(SELECT 1 FROM "public"."users" WHERE "id" = $1) AS "exists"',
			[2],
		);

		// deleteById
		mockPoolQuery.mockResolvedValueOnce({ rows: [{ id: 2 }] });
		const deleted = await usersRepo.deleteById(2);
		expect(deleted).toEqual({ id: 2 });
		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'DELETE FROM "public"."users" WHERE ctid IN (SELECT ctid FROM "public"."users" WHERE "id" = $1 LIMIT 1) RETURNING *',
			[2],
		);
	});

	test("createPostgresRepository defaults to the public schema", async () => {
		process.env.DATABASE_URL = "postgres://demo:demo@pinguinho.ddns.net:5432/db";
		const { createPostgresRepository } = require("./createRepository.cjs");
		const usersRepo = createPostgresRepository("users");

		mockPoolQuery.mockResolvedValueOnce({ rows: [] });
		await usersRepo.find();

		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'SELECT * FROM "public"."users"',
			[],
		);
	});

	test("createPostgresRepository accepts schema and primary-key column parameters", async () => {
		process.env.DATABASE_URL = "postgres://demo:demo@pinguinho.ddns.net:5432/db";
		const { createPostgresRepository } = require("./createRepository.cjs");
		const usersRepo = createPostgresRepository("users", "accounts", "user_id");

		mockPoolQuery.mockResolvedValueOnce({ rows: [{ user_id: 1 }] });
		await usersRepo.findById(1);

		expect(mockPoolQuery).toHaveBeenLastCalledWith(
			'SELECT * FROM "accounts"."users" WHERE "user_id" = $1 LIMIT $2',
			[1, 1],
		);
	});

	test("createPostgresRepository uses a separate pool for each configured database", async () => {
		process.env.DATABASE_URL = "postgres://demo:demo@pinguinho.ddns.net:5432/db";
		const { createPostgresRepository } = require("./createRepository.cjs");
		const clientsRepo = createPostgresRepository({
			database: "LDA-FINANCE",
			table: "clients",
		});
		const usersRepo = createPostgresRepository({
			database: "pingobras-sg",
			table: "users",
		});

		mockPoolQuery.mockResolvedValue({ rows: [] });
		await clientsRepo.find();
		await clientsRepo.find();
		await usersRepo.find();

		expect(MockPool).toHaveBeenNthCalledWith(
			1,
			expect.objectContaining({
				connectionString: "postgres://demo:demo@pinguinho.ddns.net:5432/LDA-FINANCE",
				database: "LDA-FINANCE",
			}),
		);
		expect(MockPool).toHaveBeenNthCalledWith(
			2,
			expect.objectContaining({
				connectionString: "postgres://demo:demo@pinguinho.ddns.net:5432/pingobras-sg",
				database: "pingobras-sg",
			}),
		);
		expect(mockPoolQuery).toHaveBeenNthCalledWith(
			1,
			'SELECT * FROM "public"."clients"',
			[],
		);
		expect(MockPool).toHaveBeenCalledTimes(2);
		expect(mockPoolQuery).toHaveBeenCalledTimes(3);
	});

	test("postgres index exports all repository and connection helpers", () => {
		const pgIndex = require("./index.cjs");

		expect(typeof pgIndex.createPostgresRepository).toBe("function");
		expect(typeof pgIndex.connectPostgres).toBe("function");
		expect(typeof pgIndex.closePostgres).toBe("function");
		expect(typeof pgIndex.getPostgresPool).toBe("function");
		expect(typeof pgIndex.queryPostgres).toBe("function");
		expect(typeof pgIndex.withPostgresTransaction).toBe("function");
		expect(typeof pgIndex.findRows).toBe("function");
		expect(typeof pgIndex.findOneRow).toBe("function");
		expect(typeof pgIndex.findRowById).toBe("function");
		expect(typeof pgIndex.insertRow).toBe("function");
		expect(typeof pgIndex.insertManyRows).toBe("function");
		expect(typeof pgIndex.updateOneRow).toBe("function");
		expect(typeof pgIndex.updateRows).toBe("function");
		expect(typeof pgIndex.upsertRow).toBe("function");
		expect(typeof pgIndex.deleteOneRow).toBe("function");
		expect(typeof pgIndex.deleteRows).toBe("function");
		expect(typeof pgIndex.countRows).toBe("function");
		expect(typeof pgIndex.existsRow).toBe("function");
	});

	test("logs operation context and detailed PostgreSQL error metadata", async () => {
		process.env.DATABASE_URL = "postgres://demo:demo@pinguinho.ddns.net:5432/db";
		const pgErr = Object.assign(new Error("duplicate key value violates unique constraint"), {
			code: "23505",
			detail: "Key (email)=(a@b.com) already exists.",
		});
		mockPoolQuery.mockRejectedValueOnce(pgErr);

		const { insertRow } = require("./operations/insert.cjs");

		await expect(insertRow("users", { email: "a@b.com" })).rejects.toThrow(
			"duplicate key",
		);

		expect(mockPgLogError).toHaveBeenCalledWith(
			expect.stringContaining("[POSTGRES] [insertRow] Falha em table=users"),
			"postgres.log",
		);
		expect(mockPgLogError).toHaveBeenCalledWith(
			expect.stringContaining("code=23505 | detail=Key (email)=(a@b.com) already exists."),
			"postgres.log",
		);
	});
});
