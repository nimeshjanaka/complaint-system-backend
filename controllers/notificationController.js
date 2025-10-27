
const { Notification, Admin, Complaint } = require('../models');

class NotificationController {
    
    static async getNotifications(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 20;
            const unreadOnly = req.query.unreadOnly === 'true';
            const type = req.query.type;
            const skip = (page - 1) * limit;

            let query = { recipientId: req.admin._id };
            if (unreadOnly) query.isRead = false;
            if (type && type !== 'all') query.type = type;

            const notifications = await Notification.find(query)
                .populate('complaintId', 'fullName typeOfComplaint location')
                .populate('senderId', 'firstName lastName role')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const total = await Notification.countDocuments(query);
            const unreadCount = await Notification.countDocuments({ 
                recipientId: req.admin._id, 
                isRead: false 
            });

            res.json({
                success: true,
                data: {
                    notifications,
                    unreadCount,
                    pagination: {
                        current: page,
                        pages: Math.ceil(total / limit),
                        total
                    }
                }
            });

        } catch (error) {
            console.error('Error fetching notifications:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch notifications'
            });
        }
    }

    
    static async markAsRead(req, res) {
        try {
            const notificationId = req.params.id;

            const notification = await Notification.findOneAndUpdate(
                { _id: notificationId, recipientId: req.admin._id },
                { isRead: true },
                { new: true }
            );

            if (!notification) {
                return res.status(404).json({
                    success: false,
                    error: 'Notification not found or access denied'
                });
            }

            res.json({
                success: true,
                message: 'Notification marked as read',
                data: { notification }
            });

        } catch (error) {
            console.error('Error marking notification as read:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update notification'
            });
        }
    }

    
    static async markAllAsRead(req, res) {
        try {
            const result = await Notification.updateMany(
                { recipientId: req.admin._id, isRead: false },
                { isRead: true }
            );

            res.json({
                success: true,
                message: 'All notifications marked as read',
                data: { updatedCount: result.modifiedCount }
            });

        } catch (error) {
            console.error('Error marking all notifications as read:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update notifications'
            });
        }
    }

    
    static async deleteNotification(req, res) {
        try {
            const notificationId = req.params.id;

            const notification = await Notification.findOneAndDelete({
                _id: notificationId,
                recipientId: req.admin._id
            });

            if (!notification) {
                return res.status(404).json({
                    success: false,
                    error: 'Notification not found or access denied'
                });
            }

            res.json({
                success: true,
                message: 'Notification deleted successfully'
            });

        } catch (error) {
            console.error('Error deleting notification:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete notification'
            });
        }
    }

    
    static async deleteReadNotifications(req, res) {
        try {
            const result = await Notification.deleteMany({
                recipientId: req.admin._id,
                isRead: true
            });

            res.json({
                success: true,
                message: 'All read notifications deleted successfully',
                data: { deletedCount: result.deletedCount }
            });

        } catch (error) {
            console.error('Error deleting read notifications:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete notifications'
            });
        }
    }

    
    static async getNotificationStats(req, res) {
        try {
            const totalNotifications = await Notification.countDocuments({ 
                recipientId: req.admin._id 
            });
            
            const unreadNotifications = await Notification.countDocuments({ 
                recipientId: req.admin._id, 
                isRead: false 
            });

            
            const notificationsByType = await Notification.aggregate([
                { $match: { recipientId: req.admin._id } },
                {
                    $group: {
                        _id: "$type",
                        count: { $sum: 1 },
                        unread: { $sum: { $cond: [{ $eq: ["$isRead", false] }, 1, 0] } }
                    }
                }
            ]);

           
            const twentyFourHoursAgo = new Date();
            twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);
            const recentNotifications = await Notification.countDocuments({
                recipientId: req.admin._id,
                createdAt: { $gte: twentyFourHoursAgo }
            });

            
            const weeklyTrend = [];
            for (let i = 6; i >= 0; i--) {
                const date = new Date();
                date.setDate(date.getDate() - i);
                const startOfDay = new Date(date.getFullYear(), date.getMonth(), date.getDate());
                const endOfDay = new Date(startOfDay.getTime() + 24 * 60 * 60 * 1000);

                const count = await Notification.countDocuments({
                    recipientId: req.admin._id,
                    createdAt: { $gte: startOfDay, $lt: endOfDay }
                });

                weeklyTrend.push({
                    date: startOfDay.toISOString().split('T')[0],
                    count
                });
            }

            res.json({
                success: true,
                data: {
                    totalNotifications,
                    unreadNotifications,
                    readNotifications: totalNotifications - unreadNotifications,
                    recentNotifications,
                    notificationsByType,
                    weeklyTrend
                }
            });

        } catch (error) {
            console.error('Error fetching notification stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch notification statistics'
            });
        }
    }

    
    static async sendNotification(req, res) {
        try {
            const { recipientId, title, message, type = 'system_notification' } = req.body;

            if (!recipientId || !title || !message) {
                return res.status(400).json({
                    success: false,
                    error: 'Recipient ID, title, and message are required'
                });
            }

            
            const recipient = await Admin.findOne({ _id: recipientId, isActive: true });
            if (!recipient) {
                return res.status(404).json({
                    success: false,
                    error: 'Recipient not found or inactive'
                });
            }

            const notification = new Notification({
                recipientId,
                senderId: req.admin._id,
                type,
                title,
                message
            });

            await notification.save();

            res.json({
                success: true,
                message: 'Notification sent successfully',
                data: { notification }
            });

        } catch (error) {
            console.error('Error sending notification:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to send notification'
            });
        }
    }

    // Broadcast notification to all admins
    static async broadcastNotification(req, res) {
        try {
            const { title, message, type = 'system_notification', targetRoles } = req.body;

            if (!title || !message) {
                return res.status(400).json({
                    success: false,
                    error: 'Title and message are required'
                });
            }

            let query = { isActive: true };
            if (targetRoles && Array.isArray(targetRoles) && targetRoles.length > 0) {
                query.role = { $in: targetRoles };
            }

            const admins = await Admin.find(query);

            const notifications = admins.map(admin => ({
                recipientId: admin._id,
                senderId: req.admin._id,
                type,
                title,
                message
            }));

            await Notification.insertMany(notifications);

            res.json({
                success: true,
                message: `Notification broadcasted to ${notifications.length} admins successfully`,
                data: { count: notifications.length }
            });

        } catch (error) {
            console.error('Error broadcasting notification:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to broadcast notification'
            });
        }
    }

    
    static async getNotificationPreferences(req, res) {
        try {
            const admin = req.admin;
            
            let preferences = {
                emailNotifications: true,
                newComplaintAssigned: true,
                statusUpdated: true,
                urgentComplaints: true,
                systemNotifications: true,
                dailyDigest: false,
                weeklyReport: true
            };

           
            if (admin.role === 'main-admin') {
                preferences.departmentReports = true;
                preferences.performanceAlerts = true;
            } else {
                preferences.departmentReports = false;
                preferences.performanceAlerts = false;
                preferences.assignmentNotifications = true;
            }

            res.json({
                success: true,
                data: { preferences }
            });

        } catch (error) {
            console.error('Error fetching notification preferences:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch preferences'
            });
        }
    }

   
    static async updateNotificationPreferences(req, res) {
        try {
            const { preferences } = req.body;

            if (!preferences || typeof preferences !== 'object') {
                return res.status(400).json({
                    success: false,
                    error: 'Valid preferences object is required'
                });
            }

            // In production, save to Admin model or UserPreferences model
            
            res.json({
                success: true,
                message: 'Notification preferences updated successfully',
                data: { preferences }
            });

        } catch (error) {
            console.error('Error updating notification preferences:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update preferences'
            });
        }
    }

   
    static async getComplaintNotifications(req, res) {
        try {
            const complaintId = req.params.complaintId;

            
            const complaint = await Complaint.findById(complaintId);
            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            
            if (req.admin.role !== 'main-admin') {
                const department = req.admin.role === 'forest-admin' ? 'forest' : 'wildlife';
                if (complaint.department !== department) {
                    return res.status(403).json({
                        success: false,
                        error: 'Access denied to this complaint'
                    });
                }
            }

            const notifications = await Notification.find({
                complaintId,
                recipientId: req.admin._id
            })
                .populate('senderId', 'firstName lastName role')
                .sort({ createdAt: -1 });

            res.json({
                success: true,
                data: { notifications }
            });

        } catch (error) {
            console.error('Error fetching complaint notifications:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaint notifications'
            });
        }
    }

    
    static async clearAllNotifications(req, res) {
        try {
            const result = await Notification.deleteMany({
                recipientId: req.admin._id
            });

            res.json({
                success: true,
                message: 'All notifications cleared successfully',
                data: { deletedCount: result.deletedCount }
            });

        } catch (error) {
            console.error('Error clearing notifications:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to clear notifications'
            });
        }
    }

   
    static async getUrgentNotifications(req, res) {
        try {
            const urgentNotifications = await Notification.find({
                recipientId: req.admin._id,
                type: { $in: ['urgent_complaint', 'system_alert'] },
                isRead: false
            })
                .populate('complaintId', 'fullName typeOfComplaint location priority')
                .populate('senderId', 'firstName lastName role')
                .sort({ createdAt: -1 })
                .limit(10);

            res.json({
                success: true,
                data: { 
                    notifications: urgentNotifications,
                    count: urgentNotifications.length
                }
            });

        } catch (error) {
            console.error('Error fetching urgent notifications:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch urgent notifications'
            });
        }
    }

    // Helper: Create notification (for internal use by other controllers)
    static async createNotification(recipientId, senderId, complaintId, type, title, message) {
        try {
            const notification = new Notification({
                recipientId,
                senderId,
                complaintId,
                type,
                title,
                message
            });

            await notification.save();
            return notification;

        } catch (error) {
            console.error('Error creating notification:', error);
            throw error;
        }
    }

   
    static async createBulkNotifications(notifications) {
        try {
            const result = await Notification.insertMany(notifications);
            return result;

        } catch (error) {
            console.error('Error creating bulk notifications:', error);
            throw error;
        }
    }
}

module.exports = NotificationController;