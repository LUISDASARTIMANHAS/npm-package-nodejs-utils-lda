const fs = require("fs");
const os = require("os");
const path = require("path");
const { parseLogLine, analyzeLogs } = require("./analytics.cjs");

jest.mock("../router/exceptionAPI.cjs", () => ({
	httpInternalServerError: jest.fn((res, msg) => res.status(500).send(msg)),
}));

describe("Logger Analytics", () => {
	let tempDir;

	beforeEach(() => {
		tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lda-logs-test-"));
	});

	afterEach(() => {
		fs.rmSync(tempDir, { recursive: true, force: true });
	});

	test("parseLogLine parses structured library logs, tags, and HTTP requests", () => {
		const sysLine =
			"\t[2026-12-08T14:10:00.000Z] [npm-package-nodejs-utils-lda] [info] [SYSTEM] GET STATUS DASHBOARD: /status";
		const parsedSys = parseLogLine(sysLine, "logs.log");
		expect(parsedSys).toEqual({
			timestamp: "2026-12-08T14:10:00.000Z",
			source: "npm-package-nodejs-utils-lda",
			level: "info",
			tag: "SYSTEM",
			method: null,
			route: null,
			message: "GET STATUS DASHBOARD: /status",
			file: "logs.log",
		});

		const reqLine =
			"\t[2026-12-08T14:15:00.000Z] [npm-package-nodejs-utils-lda] [info] REQ GET /api/users IP=127.0.0.1";
		const parsedReq = parseLogLine(reqLine, "requests.log");
		expect(parsedReq.tag).toBe("HTTP_REQUEST");
		expect(parsedReq.method).toBe("GET");
		expect(parsedReq.route).toBe("/api/users");

		const rawParsed = parseLogLine("plain unstructured log", "raw.log");
		expect(rawParsed.level).toBe("unknown");
		expect(rawParsed.tag).toBe("unstructured");

		expect(parseLogLine("   ", "empty.log")).toBeNull();
	});

	test("analyzeLogs returns empty metrics when logs directory does not exist", async () => {
		const result = await analyzeLogs({
			logsDir: path.join(tempDir, "missing-logs"),
		});

		expect(result.summary.totalLines).toBe(0);
		expect(result.summary.totalFiles).toBe(0);
		expect(result.summary.errorRate).toBe(0);
		expect(result.byFile).toEqual([]);
		expect(result.recentLogs).toEqual([]);
	});

	test("analyzeLogs aggregates metrics across files and supports filters", async () => {
		fs.writeFileSync(
			path.join(tempDir, "app.log"),
			[
				"\t[2026-12-08T10:00:00.000Z] [npm-package-nodejs-utils-lda] [info] [AUTH] Login ok",
				"\t[2026-12-08T10:30:00.000Z] [npm-package-nodejs-utils-lda] [error] [AUTH] Invalid token",
				"\t[2026-12-08T11:00:00.000Z] [npm-package-nodejs-utils-lda] [info] [SYSTEM] Boot complete",
			].join("\n"),
			"utf8",
		);

		fs.writeFileSync(
			path.join(tempDir, "http.log"),
			[
				"\t[2026-12-08T11:15:00.000Z] [npm-package-nodejs-utils-lda] [info] REQ GET /status",
				"\t[2026-12-08T11:20:00.000Z] [npm-package-nodejs-utils-lda] [info] REQ GET /status",
			].join("\n"),
			"utf8",
		);

		const full = await analyzeLogs({ logsDir: tempDir });
		expect(full.summary.totalLines).toBe(5);
		expect(full.summary.totalFiles).toBe(2);
		expect(full.summary.errorCount).toBe(1);
		expect(full.summary.infoCount).toBe(4);
		expect(full.summary.errorRate).toBe(20);
		expect(full.topTags[0]).toEqual({ name: "AUTH", count: 2 });
		expect(full.topRoutes).toEqual([{ route: "GET /status", count: 2 }]);
		expect(full.timeline).toHaveLength(2);
		expect(full.recentErrors).toHaveLength(1);

		const filtered = await analyzeLogs({
			logsDir: tempDir,
			level: "error",
			tag: "AUTH",
			search: "token",
		});
		expect(filtered.summary.totalLines).toBe(1);
		expect(filtered.recentLogs[0].message).toBe("Invalid token");
	});

	test("routerLogsDash serves dashboard HTML, analytics JSON, and protects against path traversal", async () => {
		const routerLogsDash = require("../router/routerLogsDash.cjs");
		const originalCwd = process.cwd();
		process.chdir(tempDir);

		try {
			fs.mkdirSync(path.join(tempDir, "logs"));
			fs.writeFileSync(
				path.join(tempDir, "logs", "app.log"),
				"\t[2026-12-08T12:00:00.000Z] [npm-package-nodejs-utils-lda] [info] [SYSTEM] Ready\n",
				"utf8",
			);

			const invokeRoute = async (method, routePath, params = {}, query = {}) => {
				const layer = routerLogsDash.stack.find(
					(item) => item.route && item.route.path === routePath && item.route.methods[method],
				);
				if (!layer) throw new Error(`Route ${method.toUpperCase()} ${routePath} not found`);

				const res = {
					statusCode: 200,
					body: null,
					sentFile: null,
					status(code) {
						this.statusCode = code;
						return this;
					},
					send(payload) {
						this.body = payload;
						return this;
					},
					json(payload) {
						this.body = payload;
						return this;
					},
					sendFile(filePath) {
						this.sentFile = filePath;
						return this;
					},
				};

				const req = { params, query };
				await layer.route.stack[0].handle(req, res);
				return res;
			};

			const htmlRes = await invokeRoute("get", "/");
			expect(htmlRes.statusCode).toBe(200);
			const dashboardHtml = fs.readFileSync(htmlRes.sentFile, "utf8");
			expect(dashboardHtml).toContain("Logs Analytics Dashboard");
			expect(dashboardHtml).toContain("/public/css/logs-dashboard.css");
			expect(dashboardHtml).toContain("/public/js/logs-dashboard.js");
			expect(fs.existsSync(path.resolve(__dirname, "../../public/css/logs-dashboard.css"))).toBe(true);
			expect(fs.existsSync(path.resolve(__dirname, "../../public/js/logs-dashboard.js"))).toBe(true);

			const apiRes = await invokeRoute("get", "/api/analytics");
			expect(apiRes.statusCode).toBe(200);
			expect(apiRes.body.summary.totalLines).toBe(1);
			expect(apiRes.body.topTags[0]).toEqual({ name: "SYSTEM", count: 1 });

			const traversalRes = await invokeRoute("get", "/:filename", {
				filename: "../package.json",
			});
			expect(traversalRes.statusCode).toBe(403);

			const fileRes = await invokeRoute("get", "/:filename", {
				filename: "app.log",
			});
			expect(fileRes.sentFile).toBe(path.resolve(tempDir, "logs", "app.log"));
		} finally {
			process.chdir(originalCwd);
		}
	});
});
