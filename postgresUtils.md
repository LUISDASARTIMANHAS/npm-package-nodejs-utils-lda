## PostgreSQL Utils Functions

Lista de funções disponíveis para PostgreSQL na biblioteca `npm-package-nodejs-utils-lda`.

Variáveis de ambiente suportadas automaticamente na conexão (em ordem de prioridade):
- `POSTGRES_CONNECTION_STRING`
- `DATABASE_URL`
- `CONNECTION_STRING`

```js
// Connection & Transactions
async function connectPostgres(connectionString, options = {});
async function getPostgresPool(database);
async function queryPostgres(text, params = [], database);
async function withPostgresTransaction(callback, database);
async function closePostgres(database);

// Search / Find
async function findRows(tableName, filter = {}, options = {}, database);
async function findOneRow(tableName, filter = {}, options = {}, database);
async function findRowById(tableName, id, idColumn = "id", database);
async function existsRow(tableName, filter = {}, database);
async function countRows(tableName, filter = {}, database);

// Insertion
async function insertRow(tableName, data, database);
async function insertManyRows(tableName, data, database);

// Update / Upsert
async function updateOneRow(tableName, filter, data, database);
async function updateRows(tableName, filter, data, database);
async function upsertRow(tableName, data, conflictColumns = ["id"], database);

// Deletion
async function deleteOneRow(tableName, filter, database);
async function deleteRows(tableName, filter, database);

// Repository Creation (Hibernate-style)
function createPostgresRepository({ database, table, schema = "public", idColumn = "id" });
/*
  Returns a repository bound to the database, table, and schema. Repositories
  using different database names use separate connection pools. When database
  is omitted, the configured default connection is used. The previous positional
  form createPostgresRepository(table, schema, idColumn) remains supported.
  - async find(filter = {}, options = {})
  - async findOne(filter = {}, options = {})
  - async findById(id)
  - async insert(data)
  - async save(data) // inserts or upserts when idColumn is present
  - async insertMany(data = [])
  - async update(filter, data)
  - async updateMany(filter, data)
  - async upsert(data, conflictColumns = [idColumn])
  - async delete(filter)
  - async deleteById(id)
  - async deleteMany(filter)
  - async count(filter = {})
  - async exists(filter = {})
  - async query(text, params = [])
*/
```
