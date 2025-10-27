const express = require('express');
const router = express.Router();
const NotificationController = require('../controllers/notificationController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');


router.use(authMiddleware);


router.get('/', NotificationController.getNotifications);
router.get('/stats', NotificationController.getNotificationStats);
router.get('/urgent', NotificationController.getUrgentNotifications);
router.get('/complaint/:complaintId', NotificationController.getComplaintNotifications);
router.put('/:id/read', NotificationController.markAsRead);
router.put('/mark-all-read', NotificationController.markAllAsRead);
router.delete('/:id', NotificationController.deleteNotification);
router.delete('/clear/read', NotificationController.deleteReadNotifications);
router.delete('/clear/all', NotificationController.clearAllNotifications);


router.get('/preferences', NotificationController.getNotificationPreferences);
router.put('/preferences', NotificationController.updateNotificationPreferences);


router.post('/send', roleMiddleware(['MainAdmin']), NotificationController.sendNotification);
router.post('/broadcast', roleMiddleware(['MainAdmin']), NotificationController.broadcastNotification);

module.exports = router;