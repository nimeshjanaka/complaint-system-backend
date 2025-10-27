const Complaint = require('../models/complaintSchema');
const ActionHistory = require('../models/actionHistorySchema');
const Notification = require('../models/notificationSchema');
const Admin = require('../models/adminSchema');
const DepartmentStats = require('../models/departmentStatsSchema');

class DepartmentAdminController {
    
    static async getDepartmentComplaints(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 10;
            const status = req.query.status;
            const priority = req.query.priority;
            const skip = (page - 1) * limit;

            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            let query = { department };
            if (status && status !== 'all') query.status = status;
            if (priority && priority !== 'all') query.priority = priority;

            const complaints = await Complaint.find(query)
                .populate('assignedBy assignedTo', 'firstName lastName role')
                .sort({ priority: -1, submittedAt: -1 })
                .skip(skip)
                .limit(limit);

            const total = await Complaint.countDocuments(query);

            const totalDeptComplaints = await Complaint.countDocuments({ department });
            const pendingComplaints = await Complaint.countDocuments({ department, status: 'pending' });
            const assignedComplaints = await Complaint.countDocuments({ department, status: 'assigned' });
            const inProgressComplaints = await Complaint.countDocuments({ department, status: 'in-progress' });
            const resolvedComplaints = await Complaint.countDocuments({ department, status: 'resolved' });
            const rejectedComplaints = await Complaint.countDocuments({ department, status: 'rejected' });

            const urgentComplaints = await Complaint.countDocuments({ 
                department, 
                priority: { $in: ['high', 'urgent'] },
                status: { $ne: 'resolved' }
            });

            res.json({
                success: true,
                data: {
                    complaints,
                    statistics: {
                        totalComplaints: totalDeptComplaints,
                        pendingComplaints,
                        assignedComplaints,
                        inProgressComplaints,
                        resolvedComplaints,
                        rejectedComplaints,
                        urgentComplaints
                    },
                    pagination: {
                        current: page,
                        pages: Math.ceil(total / limit),
                        total
                    }
                }
            });

        } catch (error) {
            console.error('Error fetching department complaints:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaints'
            });
        }
    }

    static async updateComplaintStatus(req, res) {
        try {
            let { status, notes } = req.body;
            const complaintId = req.params.id;
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            // Normalize status to lowercase
            if (status) {
                status = status.toLowerCase();
            }

            const validStatuses = ['assigned', 'in-progress', 'resolved', 'rejected'];
            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid status. Must be one of: assigned, in-progress, resolved, rejected'
                });
            }

            const complaint = await Complaint.findOne({ 
                _id: complaintId, 
                department 
            });

            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found or not assigned to your department'
                });
            }

            const previousStatus = complaint.status;

            complaint.status = status;
            complaint.assignedTo = req.admin._id;
            if (notes) complaint.departmentAdminNotes = notes;
            
            if (status === 'resolved') {
                complaint.resolvedAt = new Date();
            }

            await complaint.save();

            await DepartmentAdminController.createActionHistory(
                complaint._id,
                req.admin,
                `status_changed_to_${status.replace('-', '_')}`,
                previousStatus,
                status,
                notes
            );

            const mainAdmins = await Admin.find({ role: 'MainAdmin', isActive: true });
            const notifications = mainAdmins.map(admin => ({
                recipientId: admin._id,
                senderId: req.admin._id,
                complaintId: complaint._id,
                type: 'complaintresolved',
                title: 'Complaint Status Updated',
                message: `Complaint status has been updated to "${status}" by ${req.admin.firstName} ${req.admin.lastName} (${department} department)`
            }));

            if (notifications.length > 0) {
                await Notification.insertMany(notifications);
            }

            const updatedComplaint = await Complaint.findById(complaint._id)
                .populate('assignedBy assignedTo', 'firstName lastName role');

            res.json({
                success: true,
                message: `Complaint status updated to ${status} successfully`,
                data: { complaint: updatedComplaint }
            });

        } catch (error) {
            console.error('Error updating complaint status:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update complaint status'
            });
        }
    }

    static async bulkStatusUpdate(req, res) {
        try {
            let { complaintIds, status, notes } = req.body;
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            // Normalize status to lowercase
            if (status) {
                status = status.toLowerCase();
            }

            console.log('🔄 Bulk status update:', { count: complaintIds?.length, status, department });

            if (!complaintIds || !Array.isArray(complaintIds) || complaintIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'Please provide an array of complaint IDs'
                });
            }

            const validStatuses = ['assigned', 'in-progress', 'resolved', 'rejected'];
            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid status. Must be one of: assigned, in-progress, resolved, rejected'
                });
            }

            const results = {
                success: [],
                failed: []
            };

            for (const complaintId of complaintIds) {
                try {
                    const complaint = await Complaint.findOne({ 
                        _id: complaintId, 
                        department 
                    });
                    
                    if (!complaint) {
                        results.failed.push({ 
                            id: complaintId, 
                            reason: 'Complaint not found or not in your department' 
                        });
                        continue;
                    }

                    const previousStatus = complaint.status;

                    complaint.status = status;
                    complaint.assignedTo = req.admin._id;
                    if (notes) complaint.departmentAdminNotes = notes;
                    
                    if (status === 'resolved') {
                        complaint.resolvedAt = new Date();
                    }

                    await complaint.save();

                    await DepartmentAdminController.createActionHistory(
                        complaint._id,
                        req.admin,
                        `status_changed_to_${status.replace('-', '_')}`,
                        previousStatus,
                        status,
                        notes || `Bulk status update to ${status}`
                    );

                    results.success.push(complaintId);

                } catch (err) {
                    results.failed.push({ id: complaintId, reason: err.message });
                }
            }

            // Notify main admins once for bulk update
            if (results.success.length > 0) {
                const mainAdmins = await Admin.find({ role: 'MainAdmin', isActive: true });
                
                if (mainAdmins.length > 0) {
                    const notifications = mainAdmins.map(admin => ({
                        recipientId: admin._id,
                        senderId: req.admin._id,
                        complaintId: results.success[0], // Reference first complaint
                        type: 'bulk_status_update',
                        title: 'Bulk Status Update',
                        message: `${results.success.length} complaints updated to "${status}" by ${req.admin.firstName} ${req.admin.lastName} (${department} department)`
                    }));

                    await Notification.insertMany(notifications);
                }
            }

            res.json({
                success: true,
                message: `Bulk update completed. ${results.success.length} updated, ${results.failed.length} failed`,
                data: results
            });

        } catch (error) {
            console.error('💥 Error in bulk status update:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to bulk update complaint statuses'
            });
        }
    }

    static async addActionUpdate(req, res) {
        try {
            const { actionUpdate } = req.body;
            const complaintId = req.params.id;
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            if (!actionUpdate || actionUpdate.trim() === '') {
                return res.status(400).json({
                    success: false,
                    error: 'Action update is required'
                });
            }

            const complaint = await Complaint.findOne({ 
                _id: complaintId, 
                department 
            });

            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found or not assigned to your department'
                });
            }

            await DepartmentAdminController.createActionHistory(
                complaint._id,
                req.admin,
                'action_update_added',
                null,
                null,
                actionUpdate
            );

            res.json({
                success: true,
                message: 'Action update added successfully'
            });

        } catch (error) {
            console.error('Error adding action update:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to add action update'
            });
        }
    }

    static async getDepartmentStats(req, res) {
        try {
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            const totalComplaints = await Complaint.countDocuments({ department });
            const pendingComplaints = await Complaint.countDocuments({ department, status: 'pending' });
            const assignedComplaints = await Complaint.countDocuments({ department, status: 'assigned' });
            const inProgressComplaints = await Complaint.countDocuments({ department, status: 'in-progress' });
            const resolvedComplaints = await Complaint.countDocuments({ department, status: 'resolved' });
            const rejectedComplaints = await Complaint.countDocuments({ department, status: 'rejected' });

            const myComplaints = await Complaint.countDocuments({ 
                department, 
                assignedTo: req.admin._id 
            });

            const urgentComplaints = await Complaint.countDocuments({ 
                department, 
                priority: { $in: ['high', 'urgent'] },
                status: { $ne: 'resolved' }
            });

            const sevenDaysAgo = new Date();
            sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
            const recentComplaints = await Complaint.countDocuments({
                department,
                submittedAt: { $gte: sevenDaysAgo }
            });

            const resolvedWithTime = await Complaint.find({
                department,
                status: 'resolved',
                resolvedAt: { $exists: true },
                submittedAt: { $exists: true }
            });

            let avgResolutionTime = 0;
            if (resolvedWithTime.length > 0) {
                const totalResolutionTime = resolvedWithTime.reduce((sum, complaint) => {
                    return sum + (complaint.resolvedAt - complaint.submittedAt);
                }, 0);
                avgResolutionTime = Math.round((totalResolutionTime / resolvedWithTime.length) / (1000 * 60 * 60 * 24));
            }

            res.json({
                success: true,
                data: {
                    department,
                    totalComplaints,
                    pendingComplaints,
                    assignedComplaints,
                    inProgressComplaints,
                    resolvedComplaints,
                    rejectedComplaints,
                    myComplaints,
                    urgentComplaints,
                    recentComplaints,
                    avgResolutionTime,
                    resolutionRate: totalComplaints > 0 ? 
                        Math.round((resolvedComplaints / totalComplaints) * 100) : 0
                }
            });

        } catch (error) {
            console.error('Error fetching department stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch department statistics'
            });
        }
    }

    static async getComplaintsByPriority(req, res) {
        try {
            const { priority } = req.query;
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            const validPriorities = ['low', 'medium', 'high', 'urgent'];
            if (priority && !validPriorities.includes(priority)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid priority level'
                });
            }

            let query = { department };
            if (priority) query.priority = priority;

            const complaints = await Complaint.find(query)
                .populate('assignedBy assignedTo', 'firstName lastName role')
                .sort({ priority: -1, submittedAt: -1 });

            res.json({
                success: true,
                data: { complaints }
            });

        } catch (error) {
            console.error('Error fetching complaints by priority:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaints'
            });
        }
    }

    static async getDepartmentActivity(req, res) {
        try {
            const limit = parseInt(req.query.limit) || 20;
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            const departmentComplaints = await Complaint.find({ department }).select('_id');
            const complaintIds = departmentComplaints.map(c => c._id);

            const activities = await ActionHistory.find({
                complaintId: { $in: complaintIds }
            })
                .populate('complaintId', 'fullName typeOfComplaint location')
                .sort({ timestamp: -1 })
                .limit(limit);

            res.json({
                success: true,
                data: { activities }
            });

        } catch (error) {
            console.error('Error fetching department activity:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch recent activity'
            });
        }
    }

    static async getMyComplaints(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 10;
            const status = req.query.status;
            const skip = (page - 1) * limit;

            let query = { assignedTo: req.admin._id };
            if (status && status !== 'all') query.status = status;

            const complaints = await Complaint.find(query)
                .populate('assignedBy', 'firstName lastName role')
                .sort({ submittedAt: -1 })
                .skip(skip)
                .limit(limit);

            const total = await Complaint.countDocuments(query);

            res.json({
                success: true,
                data: {
                    complaints,
                    pagination: {
                        current: page,
                        pages: Math.ceil(total / limit),
                        total
                    }
                }
            });

        } catch (error) {
            console.error('Error fetching my complaints:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch assigned complaints'
            });
        }
    }

    static async getComplaintsByLocation(req, res) {
        try {
            const { location } = req.query;
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            let query = { department };
            if (location) {
                query.location = { $regex: location, $options: 'i' };
            }

            const complaints = await Complaint.find(query)
                .populate('assignedBy assignedTo', 'firstName lastName role')
                .sort({ submittedAt: -1 });

            const locationGroups = complaints.reduce((groups, complaint) => {
                const loc = complaint.location;
                if (!groups[loc]) {
                    groups[loc] = [];
                }
                groups[loc].push(complaint);
                return groups;
            }, {});

            res.json({
                success: true,
                data: {
                    complaints,
                    locationGroups,
                    totalLocations: Object.keys(locationGroups).length
                }
            });

        } catch (error) {
            console.error('Error fetching complaints by location:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaints by location'
            });
        }
    }

    static async updateDepartmentStats(req, res) {
        try {
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';
            const today = new Date();
            const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());

            const totalComplaints = await Complaint.countDocuments({ department });
            const pendingComplaints = await Complaint.countDocuments({ department, status: 'pending' });
            const inProgressComplaints = await Complaint.countDocuments({ department, status: 'in-progress' });
            const resolvedComplaints = await Complaint.countDocuments({ department, status: 'resolved' });
            const rejectedComplaints = await Complaint.countDocuments({ department, status: 'rejected' });

            const resolvedWithTime = await Complaint.find({
                department,
                status: 'resolved',
                resolvedAt: { $exists: true },
                submittedAt: { $exists: true }
            });

            let avgResolutionTime = 0;
            if (resolvedWithTime.length > 0) {
                const totalResolutionTime = resolvedWithTime.reduce((sum, complaint) => {
                    return sum + (complaint.resolvedAt - complaint.submittedAt);
                }, 0);
                avgResolutionTime = totalResolutionTime / resolvedWithTime.length / (1000 * 60 * 60);
            }

            await DepartmentStats.findOneAndUpdate(
                { department, date: startOfDay },
                {
                    totalComplaints,
                    pendingComplaints,
                    inProgressComplaints,
                    resolvedComplaints,
                    rejectedComplaints,
                    averageResolutionTime: avgResolutionTime
                },
                { upsert: true, new: true }
            );

            res.json({
                success: true,
                message: 'Department statistics updated successfully',
                data: {
                    department,
                    date: startOfDay,
                    totalComplaints,
                    pendingComplaints,
                    inProgressComplaints,
                    resolvedComplaints,
                    rejectedComplaints,
                    averageResolutionTime: Math.round(avgResolutionTime * 10) / 10
                }
            });

        } catch (error) {
            console.error('Error updating department statistics:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update department statistics'
            });
        }
    }

    static async getDepartmentTrend(req, res) {
        try {
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';
            const { days = 30 } = req.query;

            const daysAgo = new Date();
            daysAgo.setDate(daysAgo.getDate() - parseInt(days));

            const trend = await DepartmentStats.find({
                department,
                date: { $gte: daysAgo }
            }).sort({ date: 1 });

            res.json({
                success: true,
                data: { trend }
            });

        } catch (error) {
            console.error('Error fetching department trend:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch department trend'
            });
        }
    }

    static async assignComplaintToAdmin(req, res) {
        try {
            const { adminId, notes } = req.body;
            const complaintId = req.params.id;
            const department = req.admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';

            const complaint = await Complaint.findOne({ 
                _id: complaintId, 
                department 
            });

            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found or not assigned to your department'
                });
            }

            const targetAdmin = await Admin.findOne({ 
                _id: adminId, 
                role: `${department.charAt(0).toUpperCase() + department.slice(1)}Admin`,
                isActive: true 
            });

            if (!targetAdmin) {
                return res.status(404).json({
                    success: false,
                    error: 'Target admin not found or not in your department'
                });
            }

            const previousAdmin = complaint.assignedTo;
            complaint.assignedTo = adminId;
            if (notes) complaint.departmentAdminNotes = notes;

            await complaint.save();

            await DepartmentAdminController.createActionHistory(
                complaint._id,
                req.admin,
                'complaint_reassigned',
                previousAdmin ? previousAdmin.toString() : null,
                adminId.toString(),
                notes
            );

            await Notification.create({
                recipientId: adminId,
                senderId: req.admin._id,
                complaintId: complaint._id,
                type: 'new_complaint_assigned',
                title: 'Complaint Assigned to You',
                message: `A complaint has been assigned to you by ${req.admin.firstName} ${req.admin.lastName}`
            });

            const updatedComplaint = await Complaint.findById(complaint._id)
                .populate('assignedBy assignedTo', 'firstName lastName role');

            res.json({
                success: true,
                message: 'Complaint assigned successfully',
                data: { complaint: updatedComplaint }
            });

        } catch (error) {
            console.error('Error assigning complaint to admin:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to assign complaint'
            });
        }
    }

    static async createActionHistory(complaintId, admin, action, previousValue, newValue, notes = '') {
        try {
            await ActionHistory.create({
                complaintId,
                performedBy: admin._id,
                performedByName: `${admin.firstName} ${admin.lastName}`,
                performedByRole: admin.role,
                action,
                previousValue,
                newValue,
                details: notes,
                timestamp: new Date()
            });
        } catch (error) {
            console.error('Error creating action history:', error);
        }
    }
}

module.exports = DepartmentAdminController;