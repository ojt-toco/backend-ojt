const { randomUUID } = require('node:crypto');

const requiredFields = ['studentId', 'title', 'completedAt'];
const optionalFields = ['description', 'evidenceUrl'];
const allowedFields = new Set([...requiredFields, ...optionalFields]);

function validateAchievement(input, partial = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return 'Body harus berupa object JSON.';
  }
  const keys = Object.keys(input);
  if (keys.some((key) => !allowedFields.has(key))) return 'Field tidak dikenal.';
  if (partial && keys.length === 0) return 'Isi minimal satu field untuk diperbarui.';
  if (!partial && requiredFields.some((field) => !(field in input))) {
    return `Field wajib: ${requiredFields.join(', ')}.`;
  }
  for (const key of keys) {
    const value = input[key];
    if (requiredFields.includes(key) && (typeof value !== 'string' || !value.trim())) {
      return `Field ${key} wajib berupa teks yang tidak kosong.`;
    }
    if (optionalFields.includes(key) && typeof value !== 'string') {
      return `Field ${key} harus berupa teks.`;
    }
    if (key === 'completedAt' && !isValidDate(value)) {
      return 'completedAt harus berupa tanggal valid dengan format YYYY-MM-DD.';
    }
    if (key === 'evidenceUrl' && value && !isHttpUrl(value)) {
      return 'evidenceUrl harus berupa URL HTTP atau HTTPS.';
    }
  }
  return null;
}

function isValidDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isHttpUrl(value) {
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function createAchievementController(store) {
  return {
    async list(req, res, next) {
      try {
        const studentId = req.params.studentId || req.query.studentId;
        if (studentId && !(await store.get('students', studentId))) {
          return res.status(404).json({ error: 'Siswa tidak ditemukan.' });
        }
        const records = await store.list('achievements');
        return res.json(studentId ? records.filter((item) => item.studentId === studentId) : records);
      } catch (error) {
        return next(error);
      }
    },

    async get(req, res, next) {
      try {
        const record = await store.get('achievements', req.params.id);
        if (!record || (req.params.studentId && record.studentId !== req.params.studentId)) {
          return res.status(404).json({ error: 'Achievement tidak ditemukan.' });
        }
        return res.json(record);
      } catch (error) {
        return next(error);
      }
    },

    async create(req, res, next) {
      const input = { ...req.body };
      if (req.params.studentId) {
        if (input.studentId && input.studentId !== req.params.studentId) {
          return res.status(400).json({ error: 'studentId tidak sesuai dengan URL.' });
        }
        input.studentId = req.params.studentId;
      }
      const validationError = validateAchievement(input);
      if (validationError) return res.status(400).json({ error: validationError });
      try {
        if (!(await store.get('students', input.studentId))) {
          return res.status(404).json({ error: 'Siswa tidak ditemukan.' });
        }
        const now = new Date().toISOString();
        const record = await store.create('achievements', {
          id: randomUUID(),
          ...input,
          createdAt: now,
          updatedAt: now,
        });
        return res.status(201).json(record);
      } catch (error) {
        return next(error);
      }
    },

    async update(req, res, next) {
      const isPatch = req.method === 'PATCH';
      const changes = { ...(req.body || {}) };
      if (req.params.studentId && changes.studentId && changes.studentId !== req.params.studentId) {
        return res.status(400).json({ error: 'studentId tidak sesuai dengan URL.' });
      }
      const input = { ...changes };
      if (req.params.studentId && !isPatch) input.studentId = req.params.studentId;
      const validationError = validateAchievement(input, isPatch);
      if (validationError) return res.status(400).json({ error: validationError });
      try {
        const current = await store.get('achievements', req.params.id);
        if (!current || (req.params.studentId && current.studentId !== req.params.studentId)) {
          return res.status(404).json({ error: 'Achievement tidak ditemukan.' });
        }
        if (req.params.studentId) changes.studentId = req.params.studentId;
        const existingFields = Object.fromEntries([...allowedFields]
          .filter((field) => current[field] !== undefined)
          .map((field) => [field, current[field]]));
        const updatedFields = isPatch
          ? { ...existingFields, ...changes }
          : input;
        const fullValidationError = validateAchievement(updatedFields);
        if (fullValidationError) return res.status(400).json({ error: fullValidationError });
        if (!(await store.get('students', updatedFields.studentId))) {
          return res.status(404).json({ error: 'Siswa tidak ditemukan.' });
        }
        const updatedAt = new Date().toISOString();
        const record = isPatch
          ? await store.update('achievements', req.params.id, { ...changes, updatedAt })
          : await store.replace('achievements', req.params.id, {
              id: current.id,
              ...updatedFields,
              createdAt: current.createdAt,
              updatedAt,
            });
        return res.json(record);
      } catch (error) {
        return next(error);
      }
    },

    async remove(req, res, next) {
      try {
        const existing = await store.get('achievements', req.params.id);
        if (!existing || (req.params.studentId && existing.studentId !== req.params.studentId)) {
          return res.status(404).json({ error: 'Achievement tidak ditemukan.' });
        }
        const record = await store.remove('achievements', req.params.id);
        return res.json({ message: 'Achievement berhasil dihapus.', data: record });
      } catch (error) {
        return next(error);
      }
    },
  };
}

module.exports = { createAchievementController };
