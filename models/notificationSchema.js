const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema(
  {
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint' },
    type: {
      type: String,
      enum: [
        'newcomplaintassigned',
        'complaintstatusupdated',
        'complaintmovedtodepartment',
        'urgentcomplaint',
        'complaintresolved',
        'systemnotification',
      ],
      required: true,
    },
    title: { type: String, required: true },
    message: { type: String, required: true },
    isRead: { type: Boolean, default: false },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

notificationSchema.index({ recipientId: 1, isRead: 1 });
notificationSchema.index({ recipientId: 1, createdAt: -1 });
notificationSchema.index({ complaintId: 1 });

notificationSchema.statics.getUnreadCount = function (recipientId) {
  return this.countDocuments({ recipientId, isRead: false });
};

notificationSchema.statics.markAllAsRead = function (recipientId) {
  return this.updateMany({ recipientId, isRead: false }, { $set: { isRead: true } });
};

notificationSchema.statics.getRecent = function (recipientId, limit = 20) {
  return this.find({ recipientId })
    .populate('senderId', 'firstName lastName role')
    .populate('complaintId', 'fullName typeOfComplaint')
    .sort({ createdAt: -1 })
    .limit(limit);
};

const Notification = mongoose.model('Notification', notificationSchema);
module.exports = Notification;
