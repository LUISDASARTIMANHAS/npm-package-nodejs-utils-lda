## PostgreSQL Utils Functions

Lista de funções disponíveis para PostgreSQL na biblioteca `npm-package-nodejs-utils-lda`.

Variáveis de ambiente suportadas automaticamente na conexão (em ordem de prioridade):
- `POSTGRES_CONNECTION_STRING`
- `DATABASE_URL`
- `CONNECTION_STRING`

```js
// Connection & Transactions
async function connectPostgres(connectionString, options = {});
async function getPostgresPool();
async function queryPostgres(text, params = []);
async function withPostgresTransaction(callback);
async function closePostgres();

// Search / Find
async function findRows(tableName, filter = {}, options = {});
async function findOneRow(tableName, filter = {}, options = {});
async function findRowById(tableName, id, idColumn = "id");
async function existsRow(tableName, filter = {});
async function countRows(tableName, filter = {});

// Insertion
async function insertRow(tableName, data);
async function insertManyRows(tableName, data);

// Update / Upsert
async function updateOneRow(tableName, filter, data);
async function updateRows(tableName, filter, data);
async function upsertRow(tableName, data, conflictColumns = ["id"]);

// Deletion
async function deleteOneRow(tableName, filter);
async function deleteRows(tableName, filter);

// Repository Creation (Hibernate-style)
function createPostgresRepository({ table, schema, idColumn = "id" });
/*
  Returns a repository object bound to the configured table (and optional schema):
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
