import { Router } from "express";
import { fileURLToPath } from "url";
import { resolve, sep } from "path";
import { existsSync } from "fs";
import { httpForbidden, httpInternalServerError, httpNotFound } from "../exceptionAPI.mjs";
import { exposeLogsFolder } from "../../utils.mjs";
import { analyzeLogs } from "../../logger/analytics.mjs";

const routerLogsDash = Router();
const LOGS_DIR = "logs";
const DASHBOARD_PATH = fileURLToPath(new URL("../../../public/pages/logs-dashboard.html", import.meta.url));

/**
 * Renderiza o Dashboard de Analytics de Logs (/logs e /logs/analytics)
 */
routerLogsDash.get("/", (req, res) => {
	res.status(200).sendFile(DASHBOARD_PATH);
});

routerLogsDash.get("/analytics", (req, res) => {
	res.status(200).sendFile(DASHBOARD_PATH);
});

/**
 * Endpoint JSON com métricas e analytics dos arquivos em /logs
 */
routerLogsDash.get("/api/analytics", async (req, res) => {
	try {
		const { file, level, tag, search, limit } = req.query;
		const analytics = await analyzeLogs({
			logsDir: LOGS_DIR,
			file: file || undefined,
			level: level || undefined,
			tag: tag || undefined,
			search: search || undefined,
			limit: limit ? Number(limit) : 100,
		});
		res.status(200).json(analytics);
	} catch (error) {
		console.error("ERRO REAL:", error);
		httpInternalServerError(res, "Erro ao gerar analytics de logs.");
	}
});

/**
 * Permite acessar arquivos individuais
 */
routerLogsDash.get("/:filename", (req, res) => {
	const resolvedLogsDir = resolve(LOGS_DIR);
	const resolvedFilePath = resolve(resolvedLogsDir, req.params.filename);

	// Proteção contra path traversal
	if (!resolvedFilePath.startsWith(resolvedLogsDir + sep)) {
		return httpForbidden(res, "Acesso negado.");
	}

	if (!existsSync(resolvedFilePath)) {
		return httpNotFound(res, "Arquivo não encontrado.");
	}

	return res.sendFile(resolvedFilePath);
});

/**
 * Registra rota dinâmica para listagem, analytics e acesso aos logs
 * @param {import("express").Express} mainRouter
 * @returns {import("express").Express}
 */
export function logsDashboardMiddleWare(mainRouter) {
	// e necessario expor a pasta primeiro antes de ter uma rota
	exposeLogsFolder(mainRouter);

	mainRouter.use("/logs", routerLogsDash);
	console.log("\n\t[npm-package-nodejs-utils-lda] [LogsDash] loaded!");
	return mainRouter;
}

export default logsDashboardMiddleWare;
