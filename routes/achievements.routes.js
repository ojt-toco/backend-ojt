const express = require('express');

function createAchievementRouter(controller) {
  const router = express.Router({ mergeParams: true });
  router.get('/', controller.list);
  router.post('/', controller.create);
  router.get('/:id', controller.get);
  router.put('/:id', controller.update);
  router.patch('/:id', controller.update);
  router.delete('/:id', controller.remove);
  return router;
}

module.exports = { createAchievementRouter };
