const express = require("express");
const path = require("path");
const fs = require("fs");
const { httpInternalServerError } = require("../router/exceptionAPI.cjs");
const { analyzeLogs } = require("../logger/analytics.cjs");
const { renderLogsAnalyticsDashboard } = require("./logsDashboardTemplate.cjs");

const routerLogsDash = express.Router();
const LOGS_DIR = "logs";

/**
 * Renderiza o Dashboard de Analytics de Logs (/logs e /logs/analytics)
 */
routerLogsDash.get("/", (req, res) => {
	res.status(200).send(renderLogsAnalyticsDashboard());
});

routerLogsDash.get("/analytics", (req, res) => {
	res.status(200).send(renderLogsAnalyticsDashboard());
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
	const resolvedLogsDir = path.resolve(LOGS_DIR);
	const resolvedFilePath = path.resolve(resolvedLogsDir, req.params.filename);

	// Proteção contra path traversal
	if (!resolvedFilePath.startsWith(resolvedLogsDir + path.sep)) {
		return res.status(403).send("Acesso negado.");
	}

	if (!fs.existsSync(resolvedFilePath)) {
		return res.status(404).send("Arquivo não encontrado.");
	}

	return res.sendFile(resolvedFilePath);
});

module.exports = routerLogsDash;
