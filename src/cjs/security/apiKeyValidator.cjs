const {
  httpBadRequest,
  httpUnauthorized,
  httpForbidden,
} = require("../router/exceptionAPI.cjs");
const { log, logError } = require("../logger/index.cjs");

const logPath = "authorization.txt";

function formatKeyEntryMeta(entry) {
  if (!entry || typeof entry !== "object") {
    return null;
  }
  return {
    id: entry.id ?? null,
    label: entry.label ?? null,
    userId: entry.userId ?? null,
    active: entry.active,
    enabled: entry.enabled,
    hasAccess: entry.hasAccess,
    expiresAt: entry.expiresAt ?? null,
    allowedRoutes: entry.allowedRoutes ?? null,
  };
}

function formatTable(rows) {
  const maxKeyLength = rows.reduce(
    (max, [label]) => Math.max(max, label.length),
    0,
  );
  return rows
    .map(([label, value]) => `${label.padEnd(maxKeyLength)} | ${value}`)
    .join("\n");
}

function logApiKeyValidation({
  req,
  keyHeader,
  key,
  status,
  exists,
  hasAccess,
  reason,
  entry,
  options = {},
}) {
  const method = req?.method || "UNKNOWN";
  const url = req?.originalUrl || req?.path || req?.url || "<UNKNOWN>";
  const reqPath = req?.path || "<UNKNOWN>";
  const headerState =
    typeof keyHeader === "string" && keyHeader.trim() !== ""
      ? "<PRESENTE>"
      : "<AUSENTE>";
  const debugOrigin = options.debugOrigin || key?._debugOrigin;
  const entryMeta = formatKeyEntryMeta(entry);

  const rows = [
    ["method", method],
    ["url", url],
    ["path", reqPath],
    ["status", String(status)],
    ["header", headerState],
    ["storedKeys", debugOrigin ? String(debugOrigin.storedKeys) : "N/A"],
    ["envKeys", debugOrigin ? String(debugOrigin.envKeys) : "N/A"],
    ["fallback", debugOrigin ? String(debugOrigin.fallback) : "N/A"],
    ["exists", String(exists)],
    ["hasAccess", String(hasAccess)],
    ["motivo", reason],
  ];

  if (entryMeta) {
    rows.push(
      ["entryId", String(entryMeta.id)],
      ["entryLabel", String(entryMeta.label)],
      ["entryUserId", String(entryMeta.userId)],
      ["entryActive", String(entryMeta.active)],
      ["entryEnabled", String(entryMeta.enabled)],
      ["entryHasAccess", String(entryMeta.hasAccess)],
      ["expiresAt", String(entryMeta.expiresAt)],
      ["allowedRoutes", JSON.stringify(entryMeta.allowedRoutes)],
    );
  }

  const message = `[validadeApiKey]\n${formatTable(rows)}`;

  if (status === "200/NEXT") {
    log(message, logPath, 2000);
  } else {
    logError(message, logPath, 2000);
  }
}

function escapeRegex(value) {
  return value.replace(/[.+?^${}()|[\]\\]/g, "\\$&");
}

function matchAllowedRoute(route, reqPath) {
  const normalized = String(route);
  const pattern = normalized.endsWith("/*")
    ? `${escapeRegex(normalized.slice(0, -2)).replace(/\*/g, ".*")}(?:/.*)?`
    : escapeRegex(normalized).replace(/\*/g, ".*");
  return new RegExp(`^${pattern}$`).test(reqPath);
}

function resolveApiKeyState(keyHeader, key, req, options = {}) {
  let exists = false;
  let entry = null;

  if (typeof key === "string") {
    exists = key === keyHeader;
  } else if (Array.isArray(key)) {
    const match = key.find((item) =>
      typeof item === "string"
        ? item === keyHeader
        : item && typeof item === "object" && item.key === keyHeader,
    );
    if (match !== undefined) {
      exists = true;
      entry = typeof match === "object" ? match : null;
    }
  } else if (key && typeof key === "object") {
    if (Object.prototype.hasOwnProperty.call(key, keyHeader)) {
      exists = true;
      entry = key[keyHeader];
    }
  }

  if (!exists) {
    return {
      exists: false,
      hasAccess: false,
      entry: null,
      reason: "key_not_found",
    };
  }

  let hasAccess = entry !== false;
  let reason = entry === false ? "entry_is_false" : "OK";

  if (hasAccess && entry && typeof entry === "object") {
    if (
      entry.hasAccess === false ||
      entry.access === false ||
      entry.active === false ||
      entry.enabled === false
    ) {
      hasAccess = false;
      reason = "entry_inactive_or_disabled";
    } else if (
      typeof entry.expiresAt === "number" &&
      Date.now() > entry.expiresAt
    ) {
      hasAccess = false;
      reason = "entry_expired";
    } else if (Array.isArray(entry.allowedRoutes) && req?.path) {
      const allowed = entry.allowedRoutes.some((route) =>
        matchAllowedRoute(route, req.path),
      );
      if (!allowed) {
        hasAccess = false;
        reason = "route_not_allowed";
      }
    }
  }

  if (hasAccess && options) {
    if (options.hasAccess === false) {
      hasAccess = false;
      reason = "options_hasAccess_false";
    } else if (
      typeof options.hasAccess === "function" &&
      !options.hasAccess(keyHeader, req)
    ) {
      hasAccess = false;
      reason = "options_hasAccess_fn_returned_false";
    }

    if (hasAccess && options.allowedKeys !== undefined) {
      const allowedList = Array.isArray(options.allowedKeys)
        ? options.allowedKeys
        : typeof options.allowedKeys === "string"
          ? [options.allowedKeys]
          : [];
      if (!allowedList.includes(keyHeader)) {
        hasAccess = false;
        reason = "options_allowedKeys_mismatch";
      }
    }
  }

  return { exists: true, hasAccess, entry, reason };
}

/**
 * Validates the API key in the `authorization` header, returning 400 (missing/invalid header),
 * 401 (key does not exist), or 403 (key exists without access).
 */
function validadeApiKey(req, res, next, key, options = {}) {
  const keyHeader = req?.headers?.["authorization"];

  if (typeof keyHeader !== "string" || keyHeader.trim() === "") {
    logApiKeyValidation({
      req,
      keyHeader,
      key,
      status: 400,
      exists: false,
      hasAccess: false,
      reason: "missing_or_empty_authorization_header",
      entry: null,
      options,
    });
    return httpBadRequest(
      res,
      "[npm-package-nodejs-utils-lda] [validadeApiKey] Cabeçalho 'authorization' ausente ou inválido // Missing or invalid 'authorization' header.",
      {
        header: "authorization is required and must be a non-empty string",
        reason: "missing_or_empty_authorization_header",
        exists: false,
        hasAccess: false,
        path: req?.path || null,
      },
    );
  }

  const { exists, hasAccess, entry, reason } = resolveApiKeyState(
    keyHeader,
    key,
    req,
    options,
  );

  if (!exists) {
    logApiKeyValidation({
      req,
      keyHeader,
      key,
      status: 401,
      exists,
      hasAccess,
      reason,
      entry,
      options,
    });
    return httpUnauthorized(
      res,
      "[npm-package-nodejs-utils-lda] [validadeApiKey] Chave de API inexistente ou não reconhecida // API key does not exist or is unrecognized.",
      {
        header: "authorization key does not exist or is invalid",
        reason,
        exists,
        hasAccess,
        path: req?.path || null,
      },
    );
  }

  if (!hasAccess) {
    logApiKeyValidation({
      req,
      keyHeader,
      key,
      status: 403,
      exists,
      hasAccess,
      reason,
      entry,
      options,
    });
    return httpForbidden(
      res,
      "[npm-package-nodejs-utils-lda] [validadeApiKey] Acesso negado para API // Access denied for API.",
      {
        header: "authorization key does not have permission for this API",
        reason,
        exists,
        hasAccess,
        path: req?.path || null,
      },
    );
  }

  logApiKeyValidation({
    req,
    keyHeader,
    key,
    status: "200/NEXT",
    exists,
    hasAccess,
    reason,
    entry,
    options,
  });

  if (req && typeof req === "object" && entry && typeof entry === "object") {
    req.apiKey = {
      id: entry.id || null,
      userId: entry.userId || null,
      label: entry.label || null,
      allowedRoutes: entry.allowedRoutes || null,
      metadata: entry.metadata || {},
    };
  }

  return next();
}

module.exports = {
  validadeApiKey,
  resolveApiKeyState,
};
