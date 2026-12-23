const fs = require('node:fs/promises');
const path = require('node:path');

async function createJsonStore(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  let data;
  try {
    data = JSON.parse(await fs.readFile(filePath, 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw new Error(`Tidak bisa membaca data: ${error.message}`);
    data = { tasks: [], students: [] };
    await fs.writeFile(filePath, JSON.stringify(data, null, 2));
  }
  if (!Array.isArray(data.tasks) || !Array.isArray(data.students)) {
    throw new Error('File data harus memiliki array tasks dan students.');
  }
  if (!Array.isArray(data.achievements)) data.achievements = [];
  if (!Array.isArray(data.users)) data.users = [];
  if (!Array.isArray(data.daily_tasks)) data.daily_tasks = [];

  let writeQueue = Promise.resolve();
  async function persist() {
    writeQueue = writeQueue.then(async () => {
      const temporaryPath = `${filePath}.tmp`;
      await fs.writeFile(temporaryPath, JSON.stringify(data, null, 2));
      await fs.rename(temporaryPath, filePath);
    });
    return writeQueue;
  }

  return {
    async list(resource) {
      return data[resource].map((record) => ({ ...record }));
    },
    async get(resource, id) {
      const record = data[resource].find((item) => item.id === id);
      return record ? { ...record } : null;
    },
    async create(resource, record) {
      data[resource].push(record);
      await persist();
      return { ...record };
    },
    async update(resource, id, changes) {
      const index = data[resource].findIndex((item) => item.id === id);
      if (index === -1) return null;
      data[resource][index] = { ...data[resource][index], ...changes };
      await persist();
      return { ...data[resource][index] };
    },
    async replace(resource, id, record) {
      const index = data[resource].findIndex((item) => item.id === id);
      if (index === -1) return null;
      data[resource][index] = record;
      await persist();
      return { ...record };
    },
    async remove(resource, id) {
      const index = data[resource].findIndex((item) => item.id === id);
      if (index === -1) return null;
      const [record] = data[resource].splice(index, 1);
      await persist();
      return { ...record };
    },
    async findByEmail(email) {
      const normalized = email.trim().toLowerCase();
      const record = data.users.find((item) => item.email === normalized);
      return record ? { ...record } : null;
    },
  };
}

module.exports = { createJsonStore };
