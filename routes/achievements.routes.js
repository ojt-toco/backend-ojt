const express = require('express');

function createAchievementRouter(controller, auth = (_req, _res, next) => next()) {
  const router = express.Router({ mergeParams: true });
  router.get('/', controller.list);
  router.post('/', auth, controller.create);
  router.get('/:id', controller.get);
  router.put('/:id', auth, controller.update);
  router.patch('/:id', auth, controller.update);
  router.delete('/:id', auth, controller.remove);
  return router;
}

module.exports = { createAchievementRouter };
