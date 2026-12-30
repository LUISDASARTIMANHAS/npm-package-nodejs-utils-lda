
## Functions

lista de funções disponiveis na blibioteca npm-package-nodejs-utils-lda

```js
// FS SYSTEM
function fopen(filePath);
function fwrite(filePath, data);
function fwriteBin(filePath, data);
function stringToBinary(str, binaryLenght);
function freadBin(filePath);
function binaryToString(binary, binaryLenght);

// CONFIG
function configExist();
function getConfig();
function saveConfig(data);
function checkConfigValue(key, value);

function sendMail(email, subject, text, function(error,data));
function fetchGet(url, header, callback);
function fetchDownloadStream(url, callback);
function fetchPost(url, payload, header, function(error,data));
// only JSON
function fetchPostJson(url, payload, header, callback);
function setCacheHeaders(req, res, next);
function getRandomInt(max);
function getRandomBin(max);
function getRandomHex(max);
function generateToken();
function getCurrentDate();
function getUnixTimestamp();
function getUnixTimestampMs();
function getCurrentISOString();
function formatCurrentDate(locale, options);
function validadeApiKey(req, res, next, key);
function forbidden(res);
function unauthorized(res);
function notfound(res);
function discordLogs(title, message)
async function discordAwaitReply(interaction);
function autoLoader(app);
function spaceUsed(space, used);
function serverTry(res,callback)
function sendFileToDiscord(file, webhookUrl);
function log(message, filepath = "logs.txt", maxLength = 100);
function logError(message, filename, maxLength);
function logRequest(req, warning, filename, maxLength = 512);
function parseLogLine(line, filename);
async function analyzeLogs(options = {});
async function shell(cmd, args = []);
function sanitizeNetworkInterfaces(interfaces);

// OTP AUTH AND MAIL
async function requestAuthCode(email, ttlMin = 5);
function getOTP(email);
function deleteOTP(email);
function saveOTP(email, hash, expiresAt);
async function verifyAuthCode(email, code);

// API KEY VALIDATOR (security/apiKeyValidator)
function validadeApiKey(req, res, next, key, options = {});
function resolveApiKeyState(keyHeader, key, req, options = {});

// API KEY STORE (encrypted key.bin)
function generateApiKey(prefix = "lda_");
function registerApiKey(input = {}, options = {});
function getApiKeys(options = {});
function findApiKey(key, options = {});
function getUserApiKeys(userId, options = {});
function validateStoredApiKey(key, options = {});
function updateApiKey(keyOrId, updates = {}, options = {});
function revokeApiKey(keyOrId, options = {});
function deleteApiKey(keyOrId, options = {});
function setUserApiKeysActive(userId, active, options = {});
function issueUserApiKey(userId, options = {});

// ROUTER & MIDDLEWARES
function antiReplyMiddleware(app);
function applyAutoMiddlewares(app);
function cacheMiddleware(app);
function checkHeaderMiddleware(app);
function defaultRoutesMiddleware(app);
function discordRequestLoggerMiddleware(mainRouter);
function httpsFirewallMiddleware(app);
function httpsSecurityMiddleware(req, res, next);
function registerRoutes(mainRouter);
function requestLoggerMiddleware(mainRouter);
function seoTagsMiddleware(app);
function StatusDashboard(app);

// expose folders
function exposeFolders(app, folderPath, route);
function exposePublicFolder(app);
function exposeLogsFolder(app);
function fileExistAndCreate(filePath,defaultContent = []);

// MONGO DB
async function connectMongo(connectionString);
async function closeMongo();
async function findDocuments(databaseName, collectionName, query, options);
async function findOneDocument(databaseName, collectionName, query, options);
async function existsDocument(databaseName, collectionName, query);
async function countDocuments(databaseName, collectionName, query);
async function insertDocument(databaseName, collectionName, data);
async function insertManyDocuments(databaseName, collectionName, data);
async function updateOneDocument(databaseName, collectionName, filter, update, options);
async function updateManyDocuments(databaseName, collectionName, filter, update, options);
async function deleteOneDocument(databaseName, collectionName, filter);
async function deleteManyDocuments(databaseName, collectionName, filter);
async function aggregateDocuments(databaseName, collectionName, pipeline, options);
function createRepository({ database, collection });

// POSTGRESQL
async function connectPostgres(connectionString, options);
async function getPostgresPool();
async function queryPostgres(text, params);
async function withPostgresTransaction(callback);
async function closePostgres();
async function findRows(tableName, filter, options);
async function findOneRow(tableName, filter, options);
async function findRowById(tableName, id, idColumn);
async function existsRow(tableName, filter);
async function countRows(tableName, filter);
async function insertRow(tableName, data);
async function insertManyRows(tableName, data);
async function updateOneRow(tableName, filter, data);
async function updateRows(tableName, filter, data);
async function upsertRow(tableName, data, conflictColumns);
async function deleteOneRow(tableName, filter);
async function deleteRows(tableName, filter);
function createPostgresRepository({ database, table, schema = "public", idColumn = "id" });
```

# Discord Utils

[discordUtils](./discordUtils.md)

# Mongo DB Utils

[mongoUtils](./mongoUtils.md)

# PostgreSQL Utils

[postgresUtils](./postgresUtils.md)