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
  const origin = debugOrigin
    ? `storedKeys=${debugOrigin.storedKeys} | envKeys=${debugOrigin.envKeys} | fallback=${debugOrigin.fallback}`
    : "external/direct";
  const entryMeta = formatKeyEntryMeta(entry);
  const metaSuffix = entryMeta ? ` | entryMeta=${JSON.stringify(entryMeta)}` : "";
  const message = `[API KEY] ${method} ${url} | status=${status} | header=${headerState} | origem: ${origin} | exists=${exists} | hasAccess=${hasAccess} | motivo=${reason} (req.path=${reqPath})${metaSuffix}`;

  if (status === "200/NEXT") {
    log(message, logPath, 2000);
  } else {
    logError(message, logPath, 2000);
  }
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
        new RegExp(`^${String(route).replace(/\*/g, ".*")}$`).test(req.path),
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
      { header: "authorization is required and must be a non-empty string" },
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
      { header: "authorization key does not exist or is invalid" },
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
      { header: "authorization key does not have permission for this API" },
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
