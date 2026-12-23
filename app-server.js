const express = require("express");
const cors = require("cors");
const { createAuthController } = require("./controllers/auth.controller");
const { createResourceController } = require("./controllers/resource.controller");
const { createAchievementController } = require("./controllers/achievement.controller");
const { createDailyTaskController } = require("./controllers/daily-task.controller");
const { requireAuth, requireRole } = require("./middleware/auth");
const { createAuthRouter } = require("./routes/auth.routes");
const { createTasksRouter } = require("./routes/tasks.routes");
const { createStudentsRouter } = require("./routes/students.routes");
const { createAchievementRouter } = require("./routes/achievements.routes");
const { createDailyTasksRouter } = require("./routes/daily-tasks.routes");
const { createJsonStore } = require("./lib/json-store");
const { createSupabaseStore } = require("./lib/supabase-store");

function createApp(options = {}) {
  const config = {
    adminEmail: options.adminEmail ?? process.env.ADMIN_EMAIL,
    adminPassword: options.adminPassword ?? process.env.ADMIN_PASSWORD,
    jwtSecret: options.jwtSecret ?? process.env.JWT_SECRET,
    dataFile: options.dataFile ?? process.env.DATA_FILE ?? "./data/records.json",
    supabaseUrl: options.supabaseUrl ?? process.env.SUPABASE_URL,
    supabaseKey:
      options.supabaseKey ??
      process.env.SUPABASE_SECRET_KEY ??
      process.env.SUPABASE_SERVICE_ROLE_KEY,
  };
  const app = express();
  const useSupabase =
    !options.store &&
    !options.dataFile &&
    Boolean(config.supabaseUrl && config.supabaseKey);
  const storePromise = options.store
    ? Promise.resolve(options.store)
    : useSupabase
      ? createSupabaseStore({ url: config.supabaseUrl, key: config.supabaseKey })
      : createJsonStore(config.dataFile);
  const authController = createAuthController(config, () => storePromise);

  app.disable("x-powered-by");
  app.use(express.json({ limit: "1mb" }));
  app.use(cors());
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.use("/api/auth", createAuthRouter(authController));

  const auth = requireAuth(config.jwtSecret);
  const memberOrAdmin = requireRole("member", "admin");
  app.delete("/api/auth/me", auth, authController.deleteAccount);
  app.get("/api/users", auth, requireRole("pembimbing", "admin"), authController.listMembers);
  app.use("/api/daily-tasks", async (req, res, next) => {
    try {
      const store = await storePromise;
      return createDailyTasksRouter(createDailyTaskController(store), auth)(req, res, next);
    } catch (error) {
      return next(error);
    }
  });
  const achievementRoutes = ["/api/achievements", "/api/students/:studentId/achievements"];
  achievementRoutes.forEach((routePath) => {
    app.use(routePath, async (req, res, next) => {
      try {
        const store = await storePromise;
        return createAchievementRouter(createAchievementController(store), auth)(req, res, next);
      } catch (error) {
        return next(error);
      }
    });
  });
  app.use("/api/tasks", async (req, res, next) => {
    try {
      const store = await storePromise;
      const writeGuard = (req2, res2, next2) =>
        auth(req2, res2, (err) => (err ? next2(err) : memberOrAdmin(req2, res2, next2)));
      return createTasksRouter(createResourceController("tasks", store), writeGuard)(req, res, next);
    } catch (error) {
      return next(error);
    }
  });
  app.use("/api/students", async (req, res, next) => {
    try {
      const store = await storePromise;
      return createStudentsRouter(createResourceController("students", store), auth)(req, res, next);
    } catch (error) {
      return next(error);
    }
  });

  app.use((_req, res) => res.status(404).json({ error: "Endpoint tidak ditemukan." }));
  app.use((error, _req, res, _next) => {
    if (error instanceof SyntaxError && error.status === 400 && "body" in error) {
      return res.status(400).json({ error: "Format JSON tidak valid." });
    }
    console.error(error);
    return res.status(500).json({ error: "Terjadi kesalahan pada server." });
  });
  return app;
}

module.exports = { createApp };

// tambah komentar
