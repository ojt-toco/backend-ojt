const { createClient } = require('@supabase/supabase-js');

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const TABLES = {
  tasks: {
    toDb: {
      id: 'id',
      title: 'title',
      team: 'team',
      status: 'status',
      description: 'description',
      assignee: 'assignee',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
      code: 'code',
    },
    nullableFields: ['description', 'assignee', 'code'],
  },
  students: {
    toDb: {
      id: 'id',
      name: 'name',
      team: 'team',
      role: 'role',
      bio: 'bio',
      skills: 'skills',
      portfolioUrl: 'portfolio_url',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    nullableFields: ['bio', 'skills', 'portfolioUrl'],
  },
  achievements: {
    toDb: {
      id: 'id',
      studentId: 'student_id',
      title: 'title',
      completedAt: 'completed_at',
      description: 'description',
      evidenceUrl: 'evidence_url',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    nullableFields: ['description', 'evidenceUrl'],
  },
  users: {
    toDb: {
      id: 'id',
      email: 'email',
      name: 'name',
      passwordHash: 'password_hash',
      role: 'role',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    nullableFields: [],
  },
  daily_tasks: {
    toDb: {
      id: 'id',
      userId: 'user_id',
      userName: 'user_name',
      userEmail: 'user_email',
      date: 'date',
      title: 'title',
      description: 'description',
      obstacles: 'obstacles',
      documentationUrl: 'documentation_url',
      feedback: 'feedback',
      feedbackBy: 'feedback_by',
      feedbackById: 'feedback_by_id',
      feedbackAt: 'feedback_at',
      feedbackStatus: 'feedback_status',
      createdAt: 'created_at',
      updatedAt: 'updated_at',
    },
    nullableFields: ['title', 'obstacles', 'documentationUrl', 'feedback', 'feedbackBy', 'feedbackById', 'feedbackAt'],
  },
};

function getTableConfig(resource) {
  const config = TABLES[resource];
  if (!config) throw new Error(`Resource tidak dikenal: ${resource}`);
  return config;
}

function toRow(resource, record, { replace = false } = {}) {
  const { toDb, nullableFields } = getTableConfig(resource);
  const row = {};
  for (const [jsKey, dbCol] of Object.entries(toDb)) {
    if (record[jsKey] !== undefined) {
      row[dbCol] = record[jsKey];
    } else if (replace && nullableFields.includes(jsKey)) {
      row[dbCol] = null;
    }
  }
  return row;
}

function fromRow(resource, row) {
  if (!row) return null;
  const { toDb } = getTableConfig(resource);
  const record = {};
  for (const [jsKey, dbCol] of Object.entries(toDb)) {
    if (row[dbCol] !== null && row[dbCol] !== undefined) {
      record[jsKey] = row[dbCol];
    }
  }
  return record;
}

function isUuid(value) {
  return typeof value === 'string' && UUID_REGEX.test(value);
}

function assertNoError(resource, error) {
  if (error) {
    throw new Error(`Supabase ${resource} error: ${error.message}`);
  }
}

async function createSupabaseStore({ url, key }) {
  if (!url || !key) {
    throw new Error('SUPABASE_URL dan SUPABASE_SECRET_KEY wajib diisi.');
  }

  const supabase = createClient(url, key, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });

  return {
    async list(resource) {
      getTableConfig(resource);
      const { data, error } = await supabase
        .from(resource)
        .select('*')
        .order('created_at', { ascending: true });
      assertNoError(resource, error);
      return (data || []).map((row) => fromRow(resource, row));
    },

    async get(resource, id) {
      getTableConfig(resource);
      if (!isUuid(id)) return null;
      const { data, error } = await supabase
        .from(resource)
        .select('*')
        .eq('id', id)
        .maybeSingle();
      assertNoError(resource, error);
      return fromRow(resource, data);
    },

    async create(resource, record) {
      const row = toRow(resource, record);
      const { data, error } = await supabase
        .from(resource)
        .insert(row)
        .select('*')
        .single();
      assertNoError(resource, error);
      return fromRow(resource, data);
    },

    async update(resource, id, changes) {
      getTableConfig(resource);
      if (!isUuid(id)) return null;
      const row = toRow(resource, changes);
      const { data, error } = await supabase
        .from(resource)
        .update(row)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      assertNoError(resource, error);
      return fromRow(resource, data);
    },

    async replace(resource, id, record) {
      getTableConfig(resource);
      if (!isUuid(id)) return null;
      const row = toRow(resource, record, { replace: true });
      const { data, error } = await supabase
        .from(resource)
        .update(row)
        .eq('id', id)
        .select('*')
        .maybeSingle();
      assertNoError(resource, error);
      return fromRow(resource, data);
    },

    async remove(resource, id) {
      getTableConfig(resource);
      if (!isUuid(id)) return null;
      const { data, error } = await supabase
        .from(resource)
        .delete()
        .eq('id', id)
        .select('*')
        .maybeSingle();
      assertNoError(resource, error);
      return fromRow(resource, data);
    },

    async findByEmail(email) {
      const normalized = email.trim().toLowerCase();
      const { data, error } = await supabase
        .from('users')
        .select('*')
        .eq('email', normalized)
        .maybeSingle();
      assertNoError('users', error);
      return fromRow('users', data);
    },
  };
}

module.exports = { createSupabaseStore };
