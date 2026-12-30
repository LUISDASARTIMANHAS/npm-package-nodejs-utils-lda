const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { log, logError } = require("../logger/index.cjs");

const logPath = "authorization.txt";

const DEFAULT_DATA_DIR = path.resolve("./data");
const DEFAULT_KEY_BIN_PATH = path.join(DEFAULT_DATA_DIR, "key.bin");
const DEFAULT_KEYS_DIR = path.resolve("./bk-keys");
const DEFAULT_MASTER_KEY_PATH = path.join(DEFAULT_KEYS_DIR, "key-store.key");

const FILE_MAGIC = Buffer.from("KBIN", "ascii");
const FILE_VERSION = 1;
const IV_LENGTH = 12;
const AUTH_TAG_LENGTH = 16;
const HEADER_LENGTH = FILE_MAGIC.length + 1 + IV_LENGTH + AUTH_TAG_LENGTH;

// Cache em memória invalidado automaticamente por mtimeMs do arquivo
const storeCache = new Map();

class ApiKeyStoreDecryptionError extends Error {
  constructor() {
    super(
      "Não foi possível descriptografar o key.bin: a chave mestra pode estar incorreta/ausente ou o arquivo pode estar corrompido. Verifique KEY_STORE_SECRET e restaure a mesma key-store.key usada para criptografá-lo.",
    );
    this.name = "ApiKeyStoreDecryptionError";
    this.code = "ERR_API_KEY_STORE_DECRYPTION";
  }
}

/**
 * Resolve o caminho do arquivo key.bin.
 * @param {object} [options]
 * @returns {string}
 */
function resolveKeyStorePath(options = {}) {
  return path.resolve(
    options.filePath || process.env.KEY_STORE_PATH || DEFAULT_KEY_BIN_PATH,
  );
}

/**
 * Garante e retorna a chave AES-256 (32 bytes) usada para criptografar o key.bin.
 * Prioridade: options.secret > process.env.KEY_STORE_SECRET > arquivo mestre ./bk-keys/key-store.key.
 *
 * @param {object} [options]
 * @returns {Buffer}
 */
function resolveMasterKey(options = {}) {
  const secret = options.secret || process.env.KEY_STORE_SECRET;
  if (secret) {
    return crypto.createHash("sha256").update(String(secret)).digest();
  }

  const masterKeyPath = path.resolve(
    options.masterKeyPath || DEFAULT_MASTER_KEY_PATH,
  );
  const masterDir = path.dirname(masterKeyPath);

  if (!fs.existsSync(masterDir)) {
    fs.mkdirSync(masterDir, { recursive: true });
  }

  if (!fs.existsSync(masterKeyPath)) {
    const filePath = resolveKeyStorePath(options);
    if (fs.existsSync(filePath)) {
      logError(
        "[API KEY STORE] key-store.key ausente enquanto key.bin existe. A chave mestra não será regenerada; restaure a chave original.",
        logPath,
        1000,
      );
      throw new ApiKeyStoreDecryptionError();
    }

    const generated = crypto.randomBytes(32);
    fs.writeFileSync(masterKeyPath, generated.toString("hex"), {
      encoding: "utf8",
      mode: 0o600,
    });
    log("[API KEY STORE] Chave mestre key-store.key gerada automaticamente", logPath, 500);
    return generated;
  }

  const hex = fs.readFileSync(masterKeyPath, "utf8").trim();
  const keyBuf = Buffer.from(hex, "hex");
  if (keyBuf.length !== 32) {
    return crypto.createHash("sha256").update(hex).digest();
  }
  return keyBuf;
}

/**
 * Criptografa um array de chaves usando AES-256-GCM.
 * Formato binário: [KBIN (4B)][versão (1B)][IV (12B)][AuthTag (16B)][Ciphertext]
 *
 * @param {Array<object>} records
 * @param {Buffer} masterKey
 * @returns {Buffer}
 */
function encryptRecords(records, masterKey) {
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", masterKey, iv);
  const plaintext = Buffer.from(JSON.stringify(records), "utf8");

  const encrypted = Buffer.concat([cipher.update(plaintext), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return Buffer.concat([
    FILE_MAGIC,
    Buffer.from([FILE_VERSION]),
    iv,
    authTag,
    encrypted,
  ]);
}

/**
 * Descriptografa o conteúdo binário do arquivo key.bin.
 *
 * @param {Buffer} fileBuffer
 * @param {Buffer} masterKey
 * @returns {Array<object>}
 */
function decryptRecords(fileBuffer, masterKey) {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length < HEADER_LENGTH) {
    throw new Error("[apiKeyStore] Arquivo key.bin corrompido ou inválido.");
  }

  const magic = fileBuffer.subarray(0, 4);
  if (!magic.equals(FILE_MAGIC)) {
    throw new Error("[apiKeyStore] Assinatura de arquivo key.bin inválida.");
  }

  const version = fileBuffer.readUInt8(4);
  if (version !== FILE_VERSION) {
    throw new Error(`[apiKeyStore] Versão não suportada do key.bin: ${version}`);
  }

  const ivStart = 5;
  const tagStart = ivStart + IV_LENGTH;
  const dataStart = tagStart + AUTH_TAG_LENGTH;

  const iv = fileBuffer.subarray(ivStart, tagStart);
  const authTag = fileBuffer.subarray(tagStart, dataStart);
  const ciphertext = fileBuffer.subarray(dataStart);

  const decipher = crypto.createDecipheriv("aes-256-gcm", masterKey, iv);
  decipher.setAuthTag(authTag);

  let decrypted;
  try {
    decrypted = Buffer.concat([
      decipher.update(ciphertext),
      decipher.final(),
    ]);
  } catch {
    logError(
      "[API KEY STORE] Falha de autenticação AES-GCM: chave mestra incorreta ou key.bin corrompido/alterado. Verifique a persistência de key-store.key e KEY_STORE_SECRET.",
      logPath,
      1000,
    );
    throw new ApiKeyStoreDecryptionError();
  }

  const parsed = JSON.parse(decrypted.toString("utf8"));
  return Array.isArray(parsed) ? parsed : [];
}

/**
 * Lê todos os registros do key.bin (criando um arquivo vazio criptografado se não existir).
 *
 * @param {object} [options]
 * @returns {Array<object>}
 */
function readKeyStore(options = {}) {
  const filePath = resolveKeyStorePath(options);
  const masterKey = resolveMasterKey(options);

  if (!fs.existsSync(filePath)) {
    log("[API KEY STORE] key.bin não encontrado; criando arquivo criptografado vazio", logPath, 500);
    writeKeyStore([], options);
    return [];
  }

  const stat = fs.statSync(filePath);
  const cacheKey = `${filePath}:${masterKey.toString("hex")}`;
  const cached = storeCache.get(cacheKey);
  if (cached && cached.mtimeMs === stat.mtimeMs) {
    return cached.records.map((item) => ({ ...item }));
  }

  const fileBuffer = fs.readFileSync(filePath);
  const records = decryptRecords(fileBuffer, masterKey);
  storeCache.set(cacheKey, { mtimeMs: stat.mtimeMs, records });
  return records.map((item) => ({ ...item }));
}

/**
 * Grava os registros criptografados no key.bin.
 *
 * @param {Array<object>} records
 * @param {object} [options]
 * @returns {boolean}
 */
function writeKeyStore(records, options = {}) {
  const filePath = resolveKeyStorePath(options);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const masterKey = resolveMasterKey(options);
  const encryptedBuffer = encryptRecords(records, masterKey);
  fs.writeFileSync(filePath, encryptedBuffer, { mode: 0o600 });

  const stat = fs.statSync(filePath);
  const cacheKey = `${filePath}:${masterKey.toString("hex")}`;
  storeCache.set(cacheKey, {
    mtimeMs: stat.mtimeMs,
    records: records.map((item) => ({ ...item })),
  });
  return true;
}

/**
 * Gera um token de API criptograficamente seguro.
 *
 * @param {string} [prefix="lda_"]
 * @returns {string}
 */
function generateApiKey(prefix = "lda_") {
  const token = crypto.randomBytes(24).toString("base64url");
  return `${prefix}${token}`;
}

/**
 * Compara duas strings em tempo constante quando possuem o mesmo tamanho.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function safeCompare(a, b) {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Cadastra uma nova API key no arquivo key.bin criptografado.
 * Não requer reinicialização do servidor.
 *
 * @param {string|object} [input={}]
 * @param {object} [options]
 * @returns {object}
 */
function registerApiKey(input = {}, options = {}) {
  const payload =
    typeof input === "string"
      ? { key: input }
      : input && typeof input === "object"
        ? input
        : {};

  const keyValue =
    typeof payload.key === "string" && payload.key.trim() !== ""
      ? payload.key.trim()
      : generateApiKey(payload.prefix || "lda_");

  const records = readKeyStore(options);

  if (records.some((entry) => safeCompare(entry.key, keyValue))) {
    logError("[API KEY STORE] Tentativa de registrar API key duplicada", logPath, 500);
    throw new Error("[apiKeyStore] API key já cadastrada.");
  }

  const now = Date.now();
  const record = {
    id: crypto.randomUUID(),
    key: keyValue,
    userId: payload.userId || null,
    label: payload.label || payload.name || null,
    allowedRoutes: Array.isArray(payload.allowedRoutes)
      ? payload.allowedRoutes
      : null,
    active: payload.active !== false,
    expiresAt: typeof payload.expiresAt === "number" ? payload.expiresAt : null,
    metadata:
      payload.metadata && typeof payload.metadata === "object"
        ? payload.metadata
        : {},
    createdAt: now,
    updatedAt: now,
  };

  records.push(record);
  writeKeyStore(records, options);
  log(
    `[API KEY STORE] API key registrada | id=${record.id} | userId=${record.userId} | label=${record.label} | active=${record.active} | expiresAt=${record.expiresAt} | allowedRoutes=${JSON.stringify(record.allowedRoutes)}`,
    logPath,
    1000,
  );
  return { ...record };
}

/**
 * Lista todas as API keys cadastradas no key.bin.
 *
 * @param {object} [options]
 * @returns {Array<object>}
 */
function getApiKeys(options = {}) {
  return readKeyStore(options);
}

/**
 * Busca um registro de API key pelo valor do token.
 *
 * @param {string} key
 * @param {object} [options]
 * @returns {object|null}
 */
function findApiKey(key, options = {}) {
  if (typeof key !== "string" || key.trim() === "") {
    return null;
  }
  const records = readKeyStore(options);
  return records.find((entry) => safeCompare(entry.key, key)) || null;
}

/**
 * Lista todas as API keys associadas a um usuário.
 *
 * @param {string} userId
 * @param {object} [options]
 * @returns {Array<object>}
 */
function getUserApiKeys(userId, options = {}) {
  if (!userId) {
    return [];
  }
  return readKeyStore(options).filter((entry) => entry.userId === userId);
}

/**
 * Valida se uma API key existe no key.bin, está ativa e não expirou.
 *
 * @param {string} key
 * @param {object} [options]
 * @returns {{ valid: boolean, record: object|null, reason?: string }}
 */
function validateStoredApiKey(key, options = {}) {
  const record = findApiKey(key, options);
  if (!record) {
    logError("[API KEY STORE] Validação falhou | reason=not_found", logPath, 500);
    return { valid: false, record: null, reason: "not_found" };
  }
  if (record.active === false || record.enabled === false) {
    logError(
      `[API KEY STORE] Validação falhou | reason=revoked | id=${record.id} | userId=${record.userId} | label=${record.label}`,
      logPath,
      500,
    );
    return { valid: false, record, reason: "revoked" };
  }
  if (typeof record.expiresAt === "number" && Date.now() > record.expiresAt) {
    logError(
      `[API KEY STORE] Validação falhou | reason=expired | id=${record.id} | userId=${record.userId} | label=${record.label}`,
      logPath,
      500,
    );
    return { valid: false, record, reason: "expired" };
  }
  return { valid: true, record };
}

/**
 * Atualiza propriedades de uma API key existente (por id ou token).
 *
 * @param {string} keyOrId
 * @param {object} updates
 * @param {object} [options]
 * @returns {object}
 */
function updateApiKey(keyOrId, updates = {}, options = {}) {
  const records = readKeyStore(options);
  const index = records.findIndex(
    (entry) => entry.id === keyOrId || safeCompare(entry.key, keyOrId),
  );

  if (index === -1) {
    logError("[API KEY STORE] Atualização falhou: API key não encontrada", logPath, 500);
    throw new Error("[apiKeyStore] API key não encontrada.");
  }

  const allowedUpdates = {};
  if (updates.label !== undefined) allowedUpdates.label = updates.label;
  if (updates.allowedRoutes !== undefined) {
    allowedUpdates.allowedRoutes = Array.isArray(updates.allowedRoutes)
      ? updates.allowedRoutes
      : null;
  }
  if (updates.active !== undefined) allowedUpdates.active = Boolean(updates.active);
  if (updates.expiresAt !== undefined) {
    allowedUpdates.expiresAt =
      typeof updates.expiresAt === "number" ? updates.expiresAt : null;
  }
  if (updates.metadata !== undefined && typeof updates.metadata === "object") {
    allowedUpdates.metadata = updates.metadata;
  }

  records[index] = {
    ...records[index],
    ...allowedUpdates,
    updatedAt: Date.now(),
  };

  writeKeyStore(records, options);
  log(
    `[API KEY STORE] API key atualizada | id=${records[index].id} | active=${records[index].active} | label=${records[index].label} | expiresAt=${records[index].expiresAt} | allowedRoutes=${JSON.stringify(records[index].allowedRoutes)}`,
    logPath,
    1000,
  );
  return { ...records[index] };
}

/**
 * Revoga (desativa) uma API key por id ou token.
 *
 * @param {string} keyOrId
 * @param {object} [options]
 * @returns {object}
 */
function revokeApiKey(keyOrId, options = {}) {
  return updateApiKey(keyOrId, { active: false }, options);
}

/**
 * Remove permanentemente uma API key por id ou token.
 *
 * @param {string} keyOrId
 * @param {object} [options]
 * @returns {boolean}
 */
function deleteApiKey(keyOrId, options = {}) {
  const records = readKeyStore(options);
  const nextRecords = records.filter(
    (entry) => entry.id !== keyOrId && !safeCompare(entry.key, keyOrId),
  );

  if (nextRecords.length === records.length) {
    return false;
  }

  writeKeyStore(nextRecords, options);
  log("[API KEY STORE] API key removida", logPath, 500);
  return true;
}

/**
 * Atualiza o status (active) de todas as keys de um usuário.
 *
 * @param {string} userId
 * @param {boolean} active
 * @param {object} [options]
 * @returns {number} Quantidade de keys atualizadas
 */
function setUserApiKeysActive(userId, active, options = {}) {
  if (!userId) return 0;
  const records = readKeyStore(options);
  let count = 0;
  const now = Date.now();

  const updated = records.map((entry) => {
    if (entry.userId === userId) {
      count++;
      return { ...entry, active: Boolean(active), updatedAt: now };
    }
    return entry;
  });

  if (count > 0) {
    writeKeyStore(updated, options);
    log(
      `[API KEY STORE] Status atualizado | userId=${userId} | active=${Boolean(active)} | count=${count}`,
      logPath,
      500,
    );
  }
  return count;
}

module.exports = {
  DEFAULT_KEY_BIN_PATH,
  ApiKeyStoreDecryptionError,
  generateApiKey,
  registerApiKey,
  getApiKeys,
  findApiKey,
  getUserApiKeys,
  validateStoredApiKey,
  updateApiKey,
  revokeApiKey,
  deleteApiKey,
  setUserApiKeysActive,
};
