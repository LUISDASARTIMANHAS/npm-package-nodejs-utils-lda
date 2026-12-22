const crypto = require("crypto");

const { SYSTEM_ROLES } = require("./roles.cjs");

const { initDatabase, readUsers, writeUsers } = require("./database.cjs");

const { validateUsername, validateEmail } = require("./validators.cjs");

const { defaultUserSchema } = require("./user.types.cjs");
const {
	registerApiKey,
	setUserApiKeysActive,
} = require("../security/apiKeyStore.cjs");

initDatabase();

/**
 * Cria usuário
 * @param {Object} data
 */
function createUser(data) {
	const users = readUsers();

	validateUsername(data.username);
	validateEmail(data.email);

	const usernameExists = users.some(
		(u) => u.username.toLowerCase() === data.username.toLowerCase(),
	);

	if (usernameExists) {
		throw new Error("Username já existe");
	}

	const emailExists = users.some(
		(u) => u.email && u.email.toLowerCase() === data.email?.toLowerCase(),
	);

	if (emailExists) {
		throw new Error("Email já existe");
	}

	const now = Date.now();
	const {
		autoCreateApiKey = true,
		apiToken,
		apiKeyOptions,
		...userData
	} = data;

	const user = {
		...defaultUserSchema,
		...userData,

		id: crypto.randomUUID(),

		createdAt: now,
		updatedAt: now,
	};

	users.push(user);

	writeUsers(users);

	if (autoCreateApiKey !== false) {
		const keyRecord = registerApiKey({
			userId: user.id,
			label: `user:${user.username}`,
			...(apiToken ? { key: apiToken } : {}),
			...(apiKeyOptions && typeof apiKeyOptions === "object"
				? apiKeyOptions
				: {}),
		});

		return {
			...user,
			apiToken: keyRecord.key,
		};
	}

	return user;
}

/**
 * Cria usuário comum
 * @param {Object} data
 */
function createDefaultUser(data) {
	return createUser({
		...data,
		roles: [SYSTEM_ROLES.USER],
	});
}

/**
 * Cria moderador
 * @param {Object} data
 */
function createModerator(data) {
	return createUser({
		...data,
		roles: [SYSTEM_ROLES.USER, SYSTEM_ROLES.MODERATOR],
	});
}

/**
 * Cria administrador
 * @param {Object} data
 */
function createAdmin(data) {
	return createUser({
		...data,
		roles: [SYSTEM_ROLES.USER, SYSTEM_ROLES.MODERATOR, SYSTEM_ROLES.ADMIN],
	});
}

/**
 * Cria owner
 * @param {Object} data
 */
function createOwner(data) {
	return createUser({
		...data,
		roles: [
			SYSTEM_ROLES.USER,
			SYSTEM_ROLES.MODERATOR,
			SYSTEM_ROLES.ADMIN,
			SYSTEM_ROLES.OWNER,
		],
	});
}

/**
 * Atualiza usuário
 * @param {string} id
 * @param {Object} updates
 */
function updateUser(id, updates) {
	const users = readUsers();

	const index = users.findIndex((u) => u.id === id);

	if (index === -1) {
		throw new Error("Usuário não encontrado");
	}

	if (updates.username) {
		validateUsername(updates.username);

		const exists = users.some(
			(u) =>
				u.id !== id &&
				u.username.toLowerCase() === updates.username.toLowerCase(),
		);

		if (exists) {
			throw new Error("Username já está em uso");
		}
	}

	if (updates.email) {
		validateEmail(updates.email);
	}

	users[index] = {
		...users[index],
		...updates,
		updatedAt: Date.now(),
	};

	writeUsers(users);

	return users[index];
}

/**
 * Soft delete
 * @param {string} id
 */
function deleteUser(id) {
	const user = updateUser(id, {
		deleted: true,
		ativo: false,
	});
	setUserApiKeysActive(id, false);
	return user;
}

/**
 * Desativa usuário
 * @param {string} id
 */
function disableUser(id) {
	const user = updateUser(id, {
		ativo: false,
	});
	setUserApiKeysActive(id, false);
	return user;
}

/**
 * Reativa usuário
 * @param {string} id
 */
function reactivateUser(id) {
	const user = updateUser(id, {
		ativo: true,
	});
	setUserApiKeysActive(id, true);
	return user;
}

/**
 * Emite um novo token de API no key.bin para um usuário existente
 * @param {string} userId
 * @param {Object} [options]
 */
function issueUserApiKey(userId, options = {}) {
	const users = readUsers();
	const user = users.find((u) => u.id === userId);
	if (!user) {
		throw new Error("Usuário não encontrado");
	}
	return registerApiKey({
		label: `user:${user.username}`,
		...options,
		userId: user.id,
	});
}

module.exports = {
  createUser,
  createDefaultUser,
  createModerator,
  createAdmin,
  createOwner,

  updateUser,
  deleteUser,
  disableUser,
  reactivateUser,
  issueUserApiKey,
};
