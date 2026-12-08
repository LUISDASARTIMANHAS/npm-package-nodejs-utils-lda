const fs = require("fs");
const path = require("path");

const LOG_LINE_REGEX =
	/^\s*\[(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z)\]\s+\[([^\]]+)\]\s+\[([^\]]+)\]\s*(.*)$/;
const TAG_REGEX = /^\[([^\]]+)\]\s*/;
const REQ_REGEX = /\bREQ\s+(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+(\S+)/i;

/**
 * Faz o parse de uma linha de log gerada pela biblioteca.
 *
 * @param {string} line
 * @param {string} filename
 * @returns {object|null}
 */
function parseLogLine(line, filename) {
	if (!line || !line.trim()) {
		return null;
	}

	const match = line.match(LOG_LINE_REGEX);
	if (!match) {
		const reqMatch = line.match(REQ_REGEX);
		return {
			timestamp: null,
			source: "raw",
			level: "unknown",
			tag: reqMatch ? "HTTP_REQUEST" : "unstructured",
			method: reqMatch ? reqMatch[1].toUpperCase() : null,
			route: reqMatch ? reqMatch[2] : null,
			message: line.trim(),
			file: filename,
		};
	}

	const [, timestamp, source, rawLevel, rest] = match;
	const level = rawLevel.toLowerCase();

	let tag = "general";
	let message = rest.trim();

	const tagMatch = message.match(TAG_REGEX);
	if (tagMatch) {
		tag = tagMatch[1].trim();
		message = message.slice(tagMatch[0].length).trim();
	}

	const reqMatch = rest.match(REQ_REGEX);
	if (reqMatch && tag === "general") {
		tag = "HTTP_REQUEST";
	}

	return {
		timestamp,
		source,
		level,
		tag,
		method: reqMatch ? reqMatch[1].toUpperCase() : null,
		route: reqMatch ? reqMatch[2] : null,
		message,
		file: filename,
	};
}

/**
 * Analisa os arquivos de log no diretório especificado e retorna métricas consolidadas.
 *
 * @param {object} [options={}]
 * @param {string} [options.logsDir="logs"]
 * @param {string} [options.file] Filtrar por nome de arquivo específico.
 * @param {string} [options.level] Filtrar por nível (info, error, warn, etc.).
 * @param {string} [options.tag] Filtrar por tag/função.
 * @param {string} [options.search] Busca textual na mensagem ou rota.
 * @param {number} [options.limit=100] Máximo de logs recentes retornados.
 * @returns {Promise<object>}
 */
async function analyzeLogs(options = {}) {
	const {
		logsDir = "logs",
		file: filterFile,
		level: filterLevel,
		tag: filterTag,
		search,
		limit = 100,
	} = options;

	const resolvedDir = path.resolve(logsDir);
	if (!fs.existsSync(resolvedDir)) {
		return {
			summary: {
				totalLines: 0,
				totalFiles: 0,
				totalSizeBytes: 0,
				errorCount: 0,
				infoCount: 0,
				warnCount: 0,
				errorRate: 0,
				firstTimestamp: null,
				lastTimestamp: null,
			},
			byLevel: {},
			byFile: [],
			topTags: [],
			topRoutes: [],
			timeline: [],
			recentErrors: [],
			recentLogs: [],
		};
	}

	const entries = await fs.promises.readdir(resolvedDir, { withFileTypes: true });
	const files = entries
		.filter((entry) => entry.isFile())
		.map((entry) => entry.name)
		.sort();

	const byLevel = {};
	const byTag = {};
	const byRoute = {};
	const timelineMap = {};
	const byFile = [];
	const allParsed = [];
	const recentErrors = [];

	let totalLines = 0;
	let totalSizeBytes = 0;
	let firstTimestamp = null;
	let lastTimestamp = null;

	const searchLower = search ? String(search).toLowerCase() : null;
	const levelLower = filterLevel ? String(filterLevel).toLowerCase() : null;
	const tagLower = filterTag ? String(filterTag).toLowerCase() : null;

	for (const filename of files) {
		const filePath = path.join(resolvedDir, filename);
		const stat = await fs.promises.stat(filePath);
		totalSizeBytes += stat.size;

		const content = await fs.promises.readFile(filePath, "utf8");
		const lines = content.split(/\r?\n/);

		const fileStats = {
			filename,
			sizeBytes: stat.size,
			lastModified: stat.mtime.toISOString(),
			lines: 0,
			info: 0,
			error: 0,
			warn: 0,
			unknown: 0,
		};

		if (filterFile && filterFile !== filename) {
			for (const line of lines) {
				const parsed = parseLogLine(line, filename);
				if (!parsed) continue;
				fileStats.lines++;
				fileStats[parsed.level] = (fileStats[parsed.level] || 0) + 1;
			}
			byFile.push(fileStats);
			continue;
		}

		for (const line of lines) {
			const parsed = parseLogLine(line, filename);
			if (!parsed) continue;

			fileStats.lines++;
			fileStats[parsed.level] = (fileStats[parsed.level] || 0) + 1;

			if (levelLower && parsed.level !== levelLower) continue;
			if (tagLower && parsed.tag.toLowerCase() !== tagLower) continue;
			if (
				searchLower &&
				!parsed.message.toLowerCase().includes(searchLower) &&
				!parsed.tag.toLowerCase().includes(searchLower) &&
				!(parsed.route && parsed.route.toLowerCase().includes(searchLower))
			) {
				continue;
			}

			totalLines++;
			byLevel[parsed.level] = (byLevel[parsed.level] || 0) + 1;
			byTag[parsed.tag] = (byTag[parsed.tag] || 0) + 1;

			if (parsed.method && parsed.route) {
				const routeKey = `${parsed.method} ${parsed.route}`;
				byRoute[routeKey] = (byRoute[routeKey] || 0) + 1;
			}

			if (parsed.timestamp) {
				if (!firstTimestamp || parsed.timestamp < firstTimestamp) {
					firstTimestamp = parsed.timestamp;
				}
				if (!lastTimestamp || parsed.timestamp > lastTimestamp) {
					lastTimestamp = parsed.timestamp;
				}

				const hourBucket = `${parsed.timestamp.slice(0, 13)}:00`;
				if (!timelineMap[hourBucket]) {
					timelineMap[hourBucket] = { hour: hourBucket, total: 0, error: 0, info: 0 };
				}
				timelineMap[hourBucket].total++;
				if (parsed.level === "error") timelineMap[hourBucket].error++;
				if (parsed.level === "info") timelineMap[hourBucket].info++;
			}

			if (parsed.level === "error") {
				recentErrors.push(parsed);
			}

			allParsed.push(parsed);
		}

		byFile.push(fileStats);
	}

	const errorCount = byLevel.error || 0;
	const infoCount = byLevel.info || 0;
	const warnCount = byLevel.warn || 0;
	const errorRate =
		totalLines > 0 ? Number(((errorCount / totalLines) * 100).toFixed(2)) : 0;

	const topTags = Object.entries(byTag)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 15)
		.map(([name, count]) => ({ name, count }));

	const topRoutes = Object.entries(byRoute)
		.sort((a, b) => b[1] - a[1])
		.slice(0, 15)
		.map(([route, count]) => ({ route, count }));

	const timeline = Object.values(timelineMap).sort((a, b) =>
		a.hour.localeCompare(b.hour),
	);

	const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 1000));

	return {
		summary: {
			totalLines,
			totalFiles: files.length,
			totalSizeBytes,
			errorCount,
			infoCount,
			warnCount,
			errorRate,
			firstTimestamp,
			lastTimestamp,
		},
		byLevel,
		byFile,
		topTags,
		topRoutes,
		timeline,
		recentErrors: recentErrors.slice(-safeLimit).reverse(),
		recentLogs: allParsed.slice(-safeLimit).reverse(),
	};
}

module.exports = {
	parseLogLine,
	analyzeLogs,
};
