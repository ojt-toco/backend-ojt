const { randomUUID } = require('node:crypto');

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MEMBER_ALLOWED_FIELDS = new Set([
  'date',
  'title',
  'description',
  'obstacles',
  'documentationUrl',
]);
const FEEDBACK_RESTRICTED_FIELDS = new Set([
  'feedback',
  'feedbackBy',
  'feedbackById',
  'feedbackAt',
  'feedbackStatus',
]);

function isValidHttpUrl(value) {
  if (value === '') return true;
  try {
    return ['http:', 'https:'].includes(new URL(value).protocol);
  } catch {
    return false;
  }
}

function isValidDate(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function isOwner(record, user) {
  if (!record || !user) return false;
  if (record.userId && user.sub && String(record.userId) === String(user.sub)) {
    return true;
  }
  if (
    record.userEmail &&
    user.email &&
    record.userEmail.toLowerCase() === user.email.toLowerCase()
  ) {
    return true;
  }
  return false;
}

function isSupervisor(user) {
  const role = String(user?.role || '').toLowerCase();
  return role === 'pembimbing' || role === 'admin';
}

function validateMemberInput(input, partial = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return { status: 400, error: 'Body harus berupa object JSON.' };
  }

  const keys = Object.keys(input);
  if (keys.some((key) => FEEDBACK_RESTRICTED_FIELDS.has(key))) {
    return { status: 403, error: 'Feedback hanya dapat diisi atau diubah oleh Pembimbing.' };
  }
  if (keys.some((key) => !MEMBER_ALLOWED_FIELDS.has(key))) {
    return { status: 400, error: 'Field tidak dikenal.' };
  }
  if (!partial) {
    if (!('date' in input) || !('description' in input)) {
      return { status: 400, error: 'Field wajib: date, description.' };
    }
  } else if (keys.length === 0) {
    return { status: 400, error: 'Isi minimal satu field untuk diperbarui.' };
  }

  if ('date' in input && !isValidDate(input.date)) {
    return { status: 400, error: 'Format tanggal harus YYYY-MM-DD.' };
  }
  if ('description' in input && (typeof input.description !== 'string' || !input.description.trim())) {
    return { status: 400, error: 'Deskripsi pekerjaan wajib diisi.' };
  }
  if ('title' in input && typeof input.title !== 'string') {
    return { status: 400, error: 'Judul aktivitas harus berupa teks.' };
  }
  if ('obstacles' in input && typeof input.obstacles !== 'string') {
    return { status: 400, error: 'Kendala harus berupa teks.' };
  }
  if ('documentationUrl' in input) {
    if (typeof input.documentationUrl !== 'string' || !isValidHttpUrl(input.documentationUrl.trim())) {
      return { status: 400, error: 'Tautan dokumentasi harus berupa URL http/https yang valid.' };
    }
  }
  return null;
}

function normalizeRecord(record) {
  const hasFeedback = Boolean(record.feedback && String(record.feedback).trim());
  return {
    ...record,
    feedbackStatus: hasFeedback ? 'reviewed' : 'pending',
  };
}

function createDailyTaskController(store) {
  return {
    async list(req, res, next) {
      try {
        const allRecords = (await store.list('daily_tasks')).map(normalizeRecord);
        const supervisor = isSupervisor(req.user);

        let filtered = supervisor
          ? allRecords
          : allRecords.filter((item) => isOwner(item, req.user));

        const { userId, date, feedbackStatus } = req.query || {};
        if (supervisor && typeof userId === 'string' && userId.trim()) {
          filtered = filtered.filter((item) => String(item.userId) === userId.trim());
        }
        if (typeof date === 'string' && date.trim()) {
          filtered = filtered.filter((item) => item.date === date.trim());
        }
        if (typeof feedbackStatus === 'string' && ['pending', 'reviewed'].includes(feedbackStatus.trim())) {
          filtered = filtered.filter((item) => item.feedbackStatus === feedbackStatus.trim());
        }

        filtered.sort((a, b) => {
          const dateCompare = String(b.date || '').localeCompare(String(a.date || ''));
          if (dateCompare !== 0) return dateCompare;
          return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
        });

        return res.json(filtered);
      } catch (error) {
        return next(error);
      }
    },

    async get(req, res, next) {
      try {
        const record = await store.get('daily_tasks', req.params.id);
        if (!record) return res.status(404).json({ error: 'Laporan Daily Task tidak ditemukan.' });
        if (!isSupervisor(req.user) && !isOwner(record, req.user)) {
          return res.status(403).json({ error: 'Anda tidak memiliki akses ke laporan ini.' });
        }
        return res.json(normalizeRecord(record));
      } catch (error) {
        return next(error);
      }
    },

    async create(req, res, next) {
      const validation = validateMemberInput(req.body, false);
      if (validation) return res.status(validation.status).json({ error: validation.error });

      try {
        const now = new Date().toISOString();
        const record = await store.create('daily_tasks', {
          id: randomUUID(),
          userId: String(req.user.sub),
          userName: req.user.name || req.user.email || 'Member',
          userEmail: req.user.email || '',
          date: req.body.date,
          title: typeof req.body.title === 'string' ? req.body.title.trim() : '',
          description: req.body.description.trim(),
          obstacles: typeof req.body.obstacles === 'string' ? req.body.obstacles.trim() : '',
          documentationUrl:
            typeof req.body.documentationUrl === 'string' ? req.body.documentationUrl.trim() : '',
          feedback: '',
          feedbackBy: '',
          feedbackById: '',
          feedbackAt: '',
          feedbackStatus: 'pending',
          createdAt: now,
          updatedAt: now,
        });
        return res.status(201).json(normalizeRecord(record));
      } catch (error) {
        return next(error);
      }
    },

    async update(req, res, next) {
      const validation = validateMemberInput(req.body, true);
      if (validation) return res.status(validation.status).json({ error: validation.error });

      try {
        const existing = await store.get('daily_tasks', req.params.id);
        if (!existing) return res.status(404).json({ error: 'Laporan Daily Task tidak ditemukan.' });
        if (!isOwner(existing, req.user)) {
          return res.status(403).json({ error: 'Anda hanya dapat mengubah Daily Task milik Anda sendiri.' });
        }

        const changes = { updatedAt: new Date().toISOString() };
        if ('date' in req.body) changes.date = req.body.date;
        if ('title' in req.body) changes.title = req.body.title.trim();
        if ('description' in req.body) changes.description = req.body.description.trim();
        if ('obstacles' in req.body) changes.obstacles = req.body.obstacles.trim();
        if ('documentationUrl' in req.body) changes.documentationUrl = req.body.documentationUrl.trim();

        const updated = await store.update('daily_tasks', req.params.id, changes);
        return res.json(normalizeRecord(updated));
      } catch (error) {
        return next(error);
      }
    },

    async remove(req, res, next) {
      try {
        const existing = await store.get('daily_tasks', req.params.id);
        if (!existing) return res.status(404).json({ error: 'Laporan Daily Task tidak ditemukan.' });
        if (!isOwner(existing, req.user) && String(req.user?.role || '').toLowerCase() !== 'admin') {
          return res.status(403).json({ error: 'Anda hanya dapat menghapus Daily Task milik Anda sendiri.' });
        }

        const removed = await store.remove('daily_tasks', req.params.id);
        return res.json({ message: 'Laporan Daily Task berhasil dihapus.', data: normalizeRecord(removed) });
      } catch (error) {
        return next(error);
      }
    },

    async submitFeedback(req, res, next) {
      const feedback = req.body?.feedback;
      if (typeof feedback !== 'string' || !feedback.trim()) {
        return res.status(400).json({ error: 'Feedback wajib diisi.' });
      }

      try {
        const existing = await store.get('daily_tasks', req.params.id);
        if (!existing) return res.status(404).json({ error: 'Laporan Daily Task tidak ditemukan.' });

        const now = new Date().toISOString();
        const updated = await store.update('daily_tasks', req.params.id, {
          feedback: feedback.trim(),
          feedbackBy: req.user.name || req.user.email || 'Pembimbing',
          feedbackById: String(req.user.sub || ''),
          feedbackAt: now,
          feedbackStatus: 'reviewed',
          updatedAt: now,
        });
        return res.json(normalizeRecord(updated));
      } catch (error) {
        return next(error);
      }
    },
  };
}

module.exports = { createDailyTaskController };
