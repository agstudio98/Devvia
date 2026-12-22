const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const controller = require('../controllers/chatController');

router.use(protect);
router.get('/', controller.listConversations);
router.get('/:id', controller.getConversation);
router.post('/:id/accept', controller.acceptInvitation);
router.post('/:id/messages', controller.sendMessage);

module.exports = router;
