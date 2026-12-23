const assert = require('node:assert/strict');
const { after, before, test } = require('node:test');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { createApp } = require('../app-server');

let baseUrl;
let server;
let dataDir;
let token;

before(async () => {
  dataDir = await fs.mkdtemp(path.join(os.tmpdir(), 'ojt-api-'));
  const app = createApp({
    adminEmail: 'admin@example.test',
    adminPassword: 'correct horse battery staple',
    jwtSecret: 'test-only-signing-secret-at-least-32-characters',
    dataFile: path.join(dataDir, 'records.json'),
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  if (dataDir) await fs.rm(dataDir, { recursive: true, force: true });
});

async function request(pathname, options = {}) {
  return fetch(`${baseUrl}${pathname}`, {
    ...options,
    headers: {
      ...(options.body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
}

test('login returns a bearer token for valid credentials and rejects invalid ones', async () => {
  const invalid = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@example.test', password: 'wrong' }),
  });
  assert.equal(invalid.status, 401);

  const response = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@example.test', password: 'correct horse battery staple' }),
  });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.user.email, 'admin@example.test');
  assert.equal(typeof result.token, 'string');
  token = result.token;
});

test('public GET endpoints work without auth while write endpoints require authentication', async () => {
  const savedToken = token;
  token = null;
  assert.equal((await request('/api/tasks')).status, 200);
  assert.equal((await request('/api/students')).status, 200);
  const writeResponse = await request('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ code: 'GM-99', title: 'Tanpa Login', team: 'gemini', status: 'todo' }),
  });
  assert.equal(writeResponse.status, 401);
  token = savedToken;
});

test('tasks support create, list, read, update, and delete', async () => {
  const created = await request('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ code: 'GM-01', title: 'Bangun API', team: 'gemini', status: 'todo' }),
  });
  assert.equal(created.status, 201);
  const task = await created.json();
  assert.ok(task.id);

  const list = await request('/api/tasks');
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).map((item) => item.id), [task.id]);

  const updated = await request(`/api/tasks/${task.id}`, {
    method: 'PUT',
    body: JSON.stringify({ title: 'API selesai', team: 'gemini', status: 'done' }),
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).title, 'API selesai');

  const deleted = await request(`/api/tasks/${task.id}`, { method: 'DELETE' });
  assert.equal(deleted.status, 200);
  assert.equal((await request(`/api/tasks/${task.id}`)).status, 404);
});

test('students support create, list, read, update, and delete', async () => {
  const created = await request('/api/students', {
    method: 'POST',
    body: JSON.stringify({ name: 'Ayu', team: 'antigravity', role: 'Designer' }),
  });
  assert.equal(created.status, 201);
  const student = await created.json();

  assert.equal((await request('/api/students')).status, 200);
  const updated = await request(`/api/students/${student.id}`, {
    method: 'PUT',
    body: JSON.stringify({ name: 'Ayu Putri', team: 'antigravity', role: 'UI Designer' }),
  });
  assert.equal((await updated.json()).name, 'Ayu Putri');

  assert.equal((await request(`/api/students/${student.id}`, { method: 'DELETE' })).status, 200);
  assert.equal((await request(`/api/students/${student.id}`)).status, 404);
});

test('invalid resource data receives a validation error', async () => {
  const response = await request('/api/tasks', {
    method: 'POST',
    body: JSON.stringify({ title: '', team: 'unknown', status: 'blocked' }),
  });
  assert.equal(response.status, 400);
});

test('achievements support create, filter by student, read, update, and delete', async () => {
  const studentResponse = await request('/api/students', {
    method: 'POST',
    body: JSON.stringify({ name: 'Nadia', team: 'gemini', role: 'Developer' }),
  });
  const student = await studentResponse.json();

  const created = await request(`/api/students/${student.id}/achievements`, {
    method: 'POST',
    body: JSON.stringify({
      title: 'Menyelesaikan modul API',
      description: 'Membuat endpoint CRUD.',
      completedAt: '2026-12-09',
    }),
  });
  assert.equal(created.status, 201);
  const achievement = await created.json();
  assert.equal(achievement.studentId, student.id);

  const list = await request(`/api/achievements?studentId=${student.id}`);
  assert.equal(list.status, 200);
  assert.deepEqual((await list.json()).map((item) => item.id), [achievement.id]);
  const studentAchievements = await request(`/api/students/${student.id}/achievements`);
  assert.deepEqual((await studentAchievements.json()).map((item) => item.id), [achievement.id]);

  const detail = await request(`/api/achievements/${achievement.id}`);
  assert.equal((await detail.json()).title, 'Menyelesaikan modul API');

  const replaced = await request(`/api/students/${student.id}/achievements/${achievement.id}`, {
    method: 'PUT',
    body: JSON.stringify({ title: 'Implementasi API OJT', completedAt: '2026-12-10' }),
  });
  assert.equal(replaced.status, 200);
  const replacement = await replaced.json();
  assert.equal(replacement.studentId, student.id);
  assert.equal(replacement.title, 'Implementasi API OJT');
  assert.equal(replacement.description, undefined);

  const updated = await request(`/api/achievements/${achievement.id}`, {
    method: 'PATCH',
    body: JSON.stringify({ description: 'CRUD telah diuji.' }),
  });
  assert.equal(updated.status, 200);
  assert.equal((await updated.json()).description, 'CRUD telah diuji.');

  const studentDelete = await request(`/api/students/${student.id}`, { method: 'DELETE' });
  assert.equal(studentDelete.status, 409);

  const deleted = await request(`/api/achievements/${achievement.id}`, { method: 'DELETE' });
  assert.equal(deleted.status, 200);
  assert.equal((await request(`/api/achievements/${achievement.id}`)).status, 404);

  await request(`/api/students/${student.id}`, { method: 'DELETE' });
});

test('achievement creation rejects an unknown student and invalid completion date', async () => {
  const response = await request('/api/achievements', {
    method: 'POST',
    body: JSON.stringify({
      studentId: 'missing-student',
      title: 'Pekerjaan selesai',
      completedAt: 'not-a-date',
    }),
  });
  assert.equal(response.status, 400);

  const unknownStudent = await request('/api/achievements', {
    method: 'POST',
    body: JSON.stringify({
      studentId: 'missing-student',
      title: 'Pekerjaan selesai',
      completedAt: '2026-12-09',
    }),
  });
  assert.equal(unknownStudent.status, 404);
});

test('register creates a new user and allows logging in with those credentials', async () => {
  const invalidPassword = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Budi',
      email: 'budi@example.test',
      password: 'short',
    }),
  });
  assert.equal(invalidPassword.status, 400);

  const registered = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Budi',
      email: 'Budi@example.test',
      password: 'password1234',
    }),
  });
  assert.equal(registered.status, 201);
  const regBody = await registered.json();
  assert.equal(regBody.user.email, 'budi@example.test');
  assert.equal(regBody.user.name, 'Budi');
  assert.equal(regBody.user.role, 'member');
  assert.equal(regBody.user.passwordHash, undefined);
  assert.equal(typeof regBody.token, 'string');

  const duplicate = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Budi Lain',
      email: 'budi@example.test',
      password: 'password1234',
    }),
  });
  assert.equal(duplicate.status, 409);

  const loggedIn = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'budi@example.test',
      password: 'password1234',
    }),
  });
  assert.equal(loggedIn.status, 200);
  const loginBody = await loggedIn.json();
  assert.equal(loginBody.user.email, 'budi@example.test');
  assert.equal(typeof loginBody.token, 'string');

  const tasksResponse = await fetch(`${baseUrl}/api/tasks`, {
    headers: { authorization: `Bearer ${loginBody.token}` },
  });
  assert.equal(tasksResponse.status, 200);
});

test('daily tasks enforce RBAC between member and pembimbing', async () => {
  const memberARes = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Member Satu',
      email: 'member1@example.test',
      password: 'password1234',
      role: 'member',
    }),
  });
  assert.equal(memberARes.status, 201);
  const memberA = await memberARes.json();

  const memberBRes = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Member Dua',
      email: 'member2@example.test',
      password: 'password1234',
      role: 'member',
    }),
  });
  assert.equal(memberBRes.status, 201);
  const memberB = await memberBRes.json();

  const pembimbingRes = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Pembimbing Satu',
      email: 'pembimbing@example.test',
      password: 'password1234',
      role: 'pembimbing',
    }),
  });
  assert.equal(pembimbingRes.status, 201);
  const pembimbing = await pembimbingRes.json();
  assert.equal(pembimbing.user.role, 'pembimbing');

  // Member A creates a daily task
  const createdRes = await fetch(`${baseUrl}/api/daily-tasks`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${memberA.token}`,
    },
    body: JSON.stringify({
      date: '2026-12-23',
      title: 'Implementasi Login',
      description: 'Mengerjakan halaman login dan validasi form.',
      obstacles: 'Tidak ada kendala berarti.',
      documentationUrl: 'https://example.com/doc',
    }),
  });
  assert.equal(createdRes.status, 201);
  const createdTask = await createdRes.json();
  assert.equal(createdTask.feedbackStatus, 'pending');
  assert.equal(createdTask.userId, memberA.user.id);

  // Member A cannot set feedback on own daily task
  const memberFeedbackAttempt = await fetch(`${baseUrl}/api/daily-tasks/${createdTask.id}`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${memberA.token}`,
    },
    body: JSON.stringify({ feedback: 'Bagus sekali' }),
  });
  assert.equal(memberFeedbackAttempt.status, 403);

  const memberFeedbackEndpoint = await fetch(`${baseUrl}/api/daily-tasks/${createdTask.id}/feedback`, {
    method: 'PUT',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${memberA.token}`,
    },
    body: JSON.stringify({ feedback: 'Bagus sekali' }),
  });
  assert.equal(memberFeedbackEndpoint.status, 403);

  // Member B cannot see or update Member A's daily task
  const memberBList = await fetch(`${baseUrl}/api/daily-tasks`, {
    headers: { authorization: `Bearer ${memberB.token}` },
  });
  assert.equal((await memberBList.json()).length, 0);

  const memberBUpdate = await fetch(`${baseUrl}/api/daily-tasks/${createdTask.id}`, {
    method: 'PATCH',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${memberB.token}`,
    },
    body: JSON.stringify({ description: 'Diubah orang lain' }),
  });
  assert.equal(memberBUpdate.status, 403);

  // Member A cannot list all members
  const memberUsersRes = await fetch(`${baseUrl}/api/users`, {
    headers: { authorization: `Bearer ${memberA.token}` },
  });
  assert.equal(memberUsersRes.status, 403);

  // Pembimbing can list members and filter daily tasks
  const usersRes = await fetch(`${baseUrl}/api/users?role=member`, {
    headers: { authorization: `Bearer ${pembimbing.token}` },
  });
  assert.equal(usersRes.status, 200);
  const membersList = await usersRes.json();
  assert.ok(membersList.some((u) => u.id === memberA.user.id));

  const pembimbingListRes = await fetch(
    `${baseUrl}/api/daily-tasks?userId=${memberA.user.id}&date=2026-12-23`,
    { headers: { authorization: `Bearer ${pembimbing.token}` } }
  );
  assert.equal(pembimbingListRes.status, 200);
  const pembimbingTasks = await pembimbingListRes.json();
  assert.equal(pembimbingTasks.length, 1);

  // Pembimbing submits feedback
  const feedbackRes = await fetch(`${baseUrl}/api/daily-tasks/${createdTask.id}/feedback`, {
    method: 'PUT',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${pembimbing.token}`,
    },
    body: JSON.stringify({ feedback: 'Lanjutkan ke integrasi dashboard.' }),
  });
  assert.equal(feedbackRes.status, 200);
  const reviewedTask = await feedbackRes.json();
  assert.equal(reviewedTask.feedbackStatus, 'reviewed');
  assert.equal(reviewedTask.feedback, 'Lanjutkan ke integrasi dashboard.');
  assert.equal(reviewedTask.feedbackBy, 'Pembimbing Satu');

  // Member A sees the feedback
  const memberReadRes = await fetch(`${baseUrl}/api/daily-tasks/${createdTask.id}`, {
    headers: { authorization: `Bearer ${memberA.token}` },
  });
  assert.equal(memberReadRes.status, 200);
  const memberRead = await memberReadRes.json();
  assert.equal(memberRead.feedback, 'Lanjutkan ke integrasi dashboard.');
  assert.equal(memberRead.feedbackStatus, 'reviewed');

  // Pembimbing cannot create a daily task on behalf of member
  const pembimbingCreateRes = await fetch(`${baseUrl}/api/daily-tasks`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${pembimbing.token}`,
    },
    body: JSON.stringify({ date: '2026-12-23', description: 'Laporan palsu' }),
  });
  assert.equal(pembimbingCreateRes.status, 403);

  // Pembimbing cannot create, edit, or delete team tasks (/api/tasks)
  const pembimbingTeamTaskRes = await fetch(`${baseUrl}/api/tasks`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${pembimbing.token}`,
    },
    body: JSON.stringify({ code: 'GM-88', title: 'Diubah Pembimbing', team: 'gemini', status: 'todo' }),
  });
  assert.equal(pembimbingTeamTaskRes.status, 403);
});

test('authenticated user can delete their own account', async () => {
  const regRes = await request('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({
      name: 'Akun Hapus',
      email: 'hapus@example.test',
      password: 'password1234',
      role: 'member',
    }),
  });
  assert.equal(regRes.status, 201);
  const reg = await regRes.json();

  const delRes = await fetch(`${baseUrl}/api/auth/me`, {
    method: 'DELETE',
    headers: { authorization: `Bearer ${reg.token}` },
  });
  assert.equal(delRes.status, 200);

  const loginAfterDelete = await request('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({
      email: 'hapus@example.test',
      password: 'password1234',
    }),
  });
  assert.equal(loginAfterDelete.status, 401);
});
