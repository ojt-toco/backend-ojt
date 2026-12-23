const crypto = require('node:crypto');
const { promisify } = require('node:util');
const jwt = require('jsonwebtoken');

const scryptAsync = promisify(crypto.scrypt);
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derivedKey = await scryptAsync(password, salt, 64);
  return `${salt}:${derivedKey.toString('hex')}`;
}

async function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const expected = Buffer.from(keyHex, 'hex');
  const actual = await scryptAsync(password, salt, 64);
  return expected.length === actual.length && crypto.timingSafeEqual(expected, actual);
}

function toPublicUser(user) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  };
}

function createAuthController({ adminEmail, adminPassword, jwtSecret }, getStore) {
  if (!adminEmail || !adminPassword) {
    throw new Error('ADMIN_EMAIL and ADMIN_PASSWORD must be configured.');
  }
  if (!jwtSecret || jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must contain at least 32 characters.');
  }

  const normalizedAdminEmail = adminEmail.trim().toLowerCase();
  const adminSalt = crypto.randomBytes(16);
  const adminPasswordHash = crypto.scryptSync(adminPassword, adminSalt, 64);

  return {
    async register(req, res, next) {
      const { name, email, password, role } = req.body || {};
      if (typeof name !== 'string' || !name.trim()) {
        return res.status(400).json({ error: 'Nama wajib diisi.' });
      }
      if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
        return res.status(400).json({ error: 'Format email tidak valid.' });
      }
      if (typeof password !== 'string' || password.length < 8) {
        return res.status(400).json({ error: 'Password minimal 8 karakter.' });
      }

      const requestedRole = typeof role === 'string' ? role.trim().toLowerCase() : 'member';
      if (!['member', 'pembimbing'].includes(requestedRole)) {
        return res.status(400).json({ error: 'Role harus member atau pembimbing.' });
      }

      const normalizedEmail = email.trim().toLowerCase();
      try {
        const store = await getStore();
        if (normalizedEmail === normalizedAdminEmail || (await store.findByEmail(normalizedEmail))) {
          return res.status(409).json({ error: 'Email sudah terdaftar.' });
        }

        const now = new Date().toISOString();
        const passwordHash = await hashPassword(password);
        const user = await store.create('users', {
          id: crypto.randomUUID(),
          email: normalizedEmail,
          name: name.trim(),
          passwordHash,
          role: requestedRole,
          createdAt: now,
          updatedAt: now,
        });

        const token = jwt.sign(
          { sub: user.id, email: user.email, name: user.name, role: user.role },
          jwtSecret,
          { expiresIn: '2h' }
        );
        return res.status(201).json({ token, user: toPublicUser(user) });
      } catch (error) {
        return next(error);
      }
    },

    async login(req, res, next) {
      const { email, password } = req.body || {};
      if (typeof email !== 'string' || typeof password !== 'string') {
        return res.status(400).json({ error: 'Email dan password wajib diisi.' });
      }

      const normalizedEmail = email.trim().toLowerCase();
      try {
        if (normalizedEmail === normalizedAdminEmail) {
          const candidateHash = crypto.scryptSync(password, adminSalt, 64);
          const passwordMatches = crypto.timingSafeEqual(adminPasswordHash, candidateHash);
          if (!passwordMatches) {
            return res.status(401).json({ error: 'Email atau password salah.' });
          }
          const token = jwt.sign(
            { sub: adminEmail, email: adminEmail, name: 'Admin', role: 'admin' },
            jwtSecret,
            { expiresIn: '2h' }
          );
          return res.json({ token, user: { email: adminEmail, name: 'Admin', role: 'admin' } });
        }

        const store = await getStore();
        const user = await store.findByEmail(normalizedEmail);
        if (!user || !(await verifyPassword(password, user.passwordHash))) {
          return res.status(401).json({ error: 'Email atau password salah.' });
        }

        const token = jwt.sign(
          { sub: user.id, email: user.email, name: user.name, role: user.role },
          jwtSecret,
          { expiresIn: '2h' }
        );
        return res.json({ token, user: toPublicUser(user) });
      } catch (error) {
        return next(error);
      }
    },

    async listMembers(req, res, next) {
      try {
        const store = await getStore();
        const users = await store.list('users');
        const roleFilter = typeof req.query?.role === 'string' ? req.query.role.trim().toLowerCase() : 'member';
        const filtered = users
          .filter((user) => !roleFilter || roleFilter === 'all' || user.role === roleFilter)
          .map(toPublicUser);
        return res.json(filtered);
      } catch (error) {
        return next(error);
      }
    },

    async deleteAccount(req, res, next) {
      if (String(req.user?.role || '').toLowerCase() === 'admin') {
        return res.status(403).json({ error: 'Akun admin utama tidak dapat dihapus.' });
      }
      const userId = req.user?.sub;
      if (!userId) {
        return res.status(401).json({ error: 'Autentikasi tidak valid.' });
      }

      try {
        const store = await getStore();
        const existing = await store.get('users', userId);
        if (!existing) {
          return res.status(404).json({ error: 'Akun tidak ditemukan.' });
        }

        const dailyTasks = await store.list('daily_tasks');
        for (const task of dailyTasks) {
          if (
            String(task.userId) === String(userId) ||
            (existing.email && task.userEmail === existing.email)
          ) {
            await store.remove('daily_tasks', task.id);
          }
        }

        await store.remove('users', userId);
        return res.json({ message: 'Akun berhasil dihapus.' });
      } catch (error) {
        return next(error);
      }
    },
  };
}

module.exports = { createAuthController };
