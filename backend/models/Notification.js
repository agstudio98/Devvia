const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
  type: { type: String, enum: ['application_sent', 'new_applicant', 'chat_invitation'], required: true },
  title: { type: String, required: true },
  message: { type: String, required: true },
  order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order' },
  conversation: { type: mongoose.Schema.Types.ObjectId, ref: 'Conversation' },
  readAt: Date
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);
