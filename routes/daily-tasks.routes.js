const express = require('express');
const { requireRole } = require('../middleware/auth');

function createDailyTasksRouter(controller, auth) {
  const router = express.Router();
  router.use(auth);
  router.get('/', controller.list);
  router.get('/:id', controller.get);
  router.post('/', requireRole('member'), controller.create);
  router.put('/:id', requireRole('member'), controller.update);
  router.patch('/:id', requireRole('member'), controller.update);
  router.delete('/:id', controller.remove);
  router.put('/:id/feedback', requireRole('pembimbing', 'admin'), controller.submitFeedback);
  router.patch('/:id/feedback', requireRole('pembimbing', 'admin'), controller.submitFeedback);
  return router;
}

module.exports = { createDailyTasksRouter };
