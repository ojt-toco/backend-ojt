# OJT Space API

Backend Express untuk login admin serta CRUD tugas, siswa, dan achievement (hasil kerja yang sudah diselesaikan tiap siswa). Data lokal disimpan di `data/records.json` dan tetap ada setelah server dimulai ulang.

## Menjalankan

```bash
npm install
npm run dev
```

Server berjalan di `http://localhost:3000`. Kredensial dan secret dibaca dari `.env`; salin `.env.example` sebagai acuan dan ganti seluruh nilai contoh sebelum dipakai di luar komputer lokal. Berkas `.env` dan data lokal tidak masuk Git.

Akun admin tunggal dikonfigurasi lewat `ADMIN_EMAIL` dan `ADMIN_PASSWORD`. Secret JWT `JWT_SECRET` wajib minimal 32 karakter.

## Endpoint

- `GET /api/health` — cek server.
- `POST /api/auth/login` — body `{ "email": "...", "password": "..." }`; respons berisi `token` dan `user`.
- `/api/tasks` — `GET` list, `POST` create, `GET /:id`, `PUT/PATCH /:id`, `DELETE /:id`.
- `/api/students` — `GET` list, `POST` create, `GET /:id`, `PUT/PATCH /:id`, `DELETE /:id`.
- `/api/achievements` — CRUD achievement; gunakan `?studentId=ID_SISWA` untuk filter per orang.
- `/api/students/:studentId/achievements` — list/buat achievement terkait siswa; endpoint `/:id` mendukung detail, ubah, dan hapus.

Semua endpoint CRUD butuh header `Authorization: Bearer TOKEN_LOGIN`. Untuk achievement, `PUT` mengganti seluruh field wajib dan `PATCH` memperbarui sebagian. Siswa tidak bisa dihapus selama masih memiliki achievement.

### Bentuk data

Task wajib: `title`, `team` (`antigravity` atau `gemini`), `status` (`todo`, `in_progress`, atau `done`). Opsional: `description`, `assignee`.

Student wajib: `name`, `team` (`antigravity` atau `gemini`), `role`. Opsional: `bio`, `skills` (array teks), `portfolioUrl` (URL HTTP/HTTPS).

Achievement wajib: `studentId`, `title`, `completedAt` (format `YYYY-MM-DD`). Opsional: `description`, `evidenceUrl` (URL HTTP/HTTPS). `studentId` harus merujuk ke siswa yang ada.

Contoh membuat achievement untuk siswa:

```http
POST /api/students/ID_SISWA/achievements
Authorization: Bearer TOKEN_LOGIN
Content-Type: application/json

{
  "title": "Menyelesaikan modul API",
  "description": "Membuat endpoint CRUD.",
  "completedAt": "2026-12-09",
  "evidenceUrl": "https://example.com/hasil"
}
```


Contoh alur login dan membuat tugas:

```bash
curl -X POST http://localhost:3000/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"email":"admin@localhost","password":"nilai-ADMIN_PASSWORD-dari-env"}'

curl -X POST http://localhost:3000/api/tasks \
  -H 'Content-Type: application/json' \
  -H 'Authorization: Bearer TOKEN_DARI_LOGIN' \
  -d '{"title":"Bangun API","team":"gemini","status":"todo"}'
```

Jalankan test integrasi dengan `npm test`.
