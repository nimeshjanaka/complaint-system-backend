const Complaint = require('../models/complaintSchema');
const ActionHistory = require('../models/actionHistorySchema');
const Notification = require('../models/notificationSchema');
const Admin = require('../models/adminSchema');

class MainAdminController {
    
    static async getAllComplaints(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 50;
            const skip = (page - 1) * limit;
            
            let query = {};
            if (req.query.department && req.query.department !== 'all') {
                query.department = req.query.department.toLowerCase();
            }
            if (req.query.status && req.query.status !== 'all') {
                query.status = req.query.status.toLowerCase();
            }

            const complaints = await Complaint.find(query)
                .populate('assignedBy', 'firstName lastName role')
                .populate('assignedTo', 'firstName lastName role')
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
            console.error('Error fetching complaints:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaints'
            });
        }
    }

    static async getDashboardStats(req, res) {
        try {
            const totalComplaints = await Complaint.countDocuments();
            const forestComplaints = await Complaint.countDocuments({ department: 'forest' });
            const wildlifeComplaints = await Complaint.countDocuments({ department: 'wildlife' });
            const pendingComplaints = await Complaint.countDocuments({ status: 'pending' });
            const unassignedComplaints = await Complaint.countDocuments({ department: 'unassigned' });

            res.json({
                success: true,
                data: {
                    totalComplaints,
                    forestComplaints,
                    wildlifeComplaints,
                    pendingComplaints,
                    unassignedComplaints
                }
            });
        } catch (error) {
            console.error('Error fetching stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch dashboard stats'
            });
        }
    }

    static async assignComplaint(req, res) {
        try {
            let { department, notes } = req.body;
            const complaintId = req.params.id;

            // Normalize department to lowercase
            if (department) {
                department = department.toLowerCase();
            }

            console.log('🎯 Assigning complaint:', { 
                complaintId, 
                department, 
                notes,
                adminId: req.admin._id,
                adminName: `${req.admin.firstName} ${req.admin.lastName}`
            });

            if (!['forest', 'wildlife'].includes(department)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid department. Must be "forest" or "wildlife"'
                });
            }

            const complaint = await Complaint.findById(complaintId);
            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            const previousDepartment = complaint.department;

            complaint.department = department;
            complaint.status = 'assigned';
            complaint.assignedBy = req.admin._id;
            complaint.assignedAt = new Date();
            if (notes) complaint.mainAdminNotes = notes;

            await complaint.save();

            console.log('✅ Complaint assigned successfully:', {
                id: complaint._id,
                from: previousDepartment,
                to: department,
                status: complaint.status
            });

            // Create action history
            await MainAdminController.createActionHistory(
                complaint._id,
                req.admin,
                `assignedto${department}`,
                previousDepartment,
                department,
                notes || `Assigned to ${department} department`
            );

            // Notify department admins
            const departmentAdmins = await Admin.find({ 
                role: `${department.charAt(0).toUpperCase() + department.slice(1)}Admin`,
                isActive: true 
            });

            console.log(' Notifying admins:', departmentAdmins.length);

            if (departmentAdmins.length > 0) {
                const notifications = departmentAdmins.map(admin => ({
                    recipientId: admin._id,
                    senderId: req.admin._id,
                    complaintId: complaint._id,
                    type: 'newcomplaintassigned',
                    title: 'New Complaint Assigned',
                    message: `A new complaint has been assigned to ${department} department by ${req.admin.firstName} ${req.admin.lastName}`
                }));

                await Notification.insertMany(notifications);
            }

            const updatedComplaint = await Complaint.findById(complaint._id)
                .populate('assignedBy assignedTo', 'firstName lastName role');

            res.json({
                success: true,
                message: `Complaint assigned to ${department} department successfully`,
                data: { complaint: updatedComplaint }
            });

        } catch (error) {
            console.error('💥 Error assigning complaint:', error);
            console.error('Error stack:', error.stack);
            res.status(500).json({
                success: false,
                error: 'Failed to assign complaint',
                details: process.env.NODE_ENV === 'development' ? error.message : undefined
            });
        }
    }

    static async bulkAssignComplaints(req, res) {
        try {
            let { complaintIds, department, notes } = req.body;

            // Normalize department to lowercase
            if (department) {
                department = department.toLowerCase();
            }

            console.log('🎯 Bulk assigning complaints:', { count: complaintIds?.length, department });

            if (!complaintIds || !Array.isArray(complaintIds) || complaintIds.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'Please provide an array of complaint IDs'
                });
            }

            if (!['forest', 'wildlife'].includes(department)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid department. Must be "forest" or "wildlife"'
                });
            }

            const results = {
                success: [],
                failed: []
            };

            for (const complaintId of complaintIds) {
                try {
                    const complaint = await Complaint.findById(complaintId);
                    
                    if (!complaint) {
                        results.failed.push({ id: complaintId, reason: 'Complaint not found' });
                        continue;
                    }

                    const previousDepartment = complaint.department;

                    complaint.department = department;
                    complaint.status = 'assigned';
                    complaint.assignedBy = req.admin._id;
                    complaint.assignedAt = new Date();
                    if (notes) complaint.mainAdminNotes = notes;

                    await complaint.save();

                    await MainAdminController.createActionHistory(
                        complaint._id,
                        req.admin,
                        `assignedto${department}`,
                        previousDepartment,
                        department,
                        notes || `Bulk assigned to ${department} department`
                    );

                    results.success.push(complaintId);

                } catch (err) {
                    results.failed.push({ id: complaintId, reason: err.message });
                }
            }

            // Notify department admins once for bulk assignment
            const departmentAdmins = await Admin.find({ 
                role: `${department.charAt(0).toUpperCase() + department.slice(1)}Admin`,
                isActive: true 
            });

            if (departmentAdmins.length > 0 && results.success.length > 0) {
                const notifications = departmentAdmins.map(admin => ({
                    recipientId: admin._id,
                    senderId: req.admin._id,
                    complaintId: results.success[0],
                    type: 'bulk_complaints_assigned',
                    title: 'Multiple Complaints Assigned',
                    message: `${results.success.length} complaints have been assigned to ${department} department by ${req.admin.firstName} ${req.admin.lastName}`
                }));

                await Notification.insertMany(notifications);
            }

            res.json({
                success: true,
                message: `Bulk assignment completed. ${results.success.length} assigned, ${results.failed.length} failed`,
                data: results
            });

        } catch (error) {
            console.error('💥 Error in bulk assignment:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to bulk assign complaints'
            });
        }
    }

    static async moveComplaint(req, res) {
        try {
            let { toDepartment, notes } = req.body;
            const complaintId = req.params.id;

            // Normalize department to lowercase
            if (toDepartment) {
                toDepartment = toDepartment.toLowerCase();
            }

            console.log('🔄 Moving complaint:', { complaintId, toDepartment, notes });

            if (!['forest', 'wildlife'].includes(toDepartment)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid department. Must be "forest" or "wildlife"'
                });
            }

            const complaint = await Complaint.findById(complaintId);
            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            if (complaint.department === toDepartment) {
                return res.status(400).json({
                    success: false,
                    error: 'Complaint is already in that department'
                });
            }

            const fromDepartment = complaint.department;

            complaint.department = toDepartment;
            complaint.assignedBy = req.admin._id;
            complaint.assignedAt = new Date();
            complaint.assignedTo = null;
            if (notes) complaint.mainAdminNotes = notes;

            await complaint.save();

            console.log('✅ Complaint moved successfully:', {
                id: complaint._id,
                from: fromDepartment,
                to: toDepartment
            });

            await MainAdminController.createActionHistory(
                complaint._id,
                req.admin,
                `movedto${toDepartment}`,
                fromDepartment,
                toDepartment,
                notes || `Moved from ${fromDepartment} to ${toDepartment} department`
            );

            const departmentAdmins = await Admin.find({ 
                role: `${toDepartment.charAt(0).toUpperCase() + toDepartment.slice(1)}Admin`,
                isActive: true 
            });

            if (departmentAdmins.length > 0) {
                const notifications = departmentAdmins.map(admin => ({
                    recipientId: admin._id,
                    senderId: req.admin._id,
                    complaintId: complaint._id,
                    type: 'complaint_moved_to_department',
                    title: 'Complaint Moved to Your Department',
                    message: `A complaint has been moved from ${fromDepartment} to ${toDepartment} department`
                }));

                await Notification.insertMany(notifications);
            }

            const updatedComplaint = await Complaint.findById(complaint._id)
                .populate('assignedBy assignedTo', 'firstName lastName role');

            res.json({
                success: true,
                message: `Complaint moved to ${toDepartment} department successfully`,
                data: { complaint: updatedComplaint }
            });

        } catch (error) {
            console.error('💥 Error moving complaint:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to move complaint'
            });
        }
    }

    static async updateComplaintPriority(req, res) {
        try {
            let { priority, notes } = req.body;
            const complaintId = req.params.id;

            // Normalize priority to lowercase
            if (priority) {
                priority = priority.toLowerCase();
            }

            const validPriorities = ['low', 'medium', 'high', 'urgent'];
            if (!validPriorities.includes(priority)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid priority level. Must be: low, medium, high, or urgent'
                });
            }

            const complaint = await Complaint.findById(complaintId);
            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            const previousPriority = complaint.priority;
            complaint.priority = priority;
            if (notes) complaint.mainAdminNotes = notes;

            await complaint.save();

            await MainAdminController.createActionHistory(
                complaint._id,
                req.admin,
                'prioritychanged',
                previousPriority,
                priority,
                notes || `Priority changed from ${previousPriority} to ${priority}`
            );

            if (priority === 'urgent' && complaint.department !== 'unassigned') {
                const departmentAdmins = await Admin.find({ 
                    role: `${complaint.department.charAt(0).toUpperCase() + complaint.department.slice(1)}Admin`,
                    isActive: true 
                });

                if (departmentAdmins.length > 0) {
                    const notifications = departmentAdmins.map(admin => ({
                        recipientId: admin._id,
                        senderId: req.admin._id,
                        complaintId: complaint._id,
                        type: 'urgent_complaint',
                        title: 'Urgent Complaint Requires Attention',
                        message: `A complaint has been marked as urgent and requires immediate attention`
                    }));

                    await Notification.insertMany(notifications);
                }
            }

            res.json({
                success: true,
                message: `Complaint priority updated to ${priority} successfully`,
                data: { complaint }
            });

        } catch (error) {
            console.error('Error updating complaint priority:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update complaint priority'
            });
        }
    }

    static async getPerformanceMetrics(req, res) {
        try {
            const performance = await Complaint.aggregate([
                { $match: { department: { $in: ['forest', 'wildlife'] } } },
                {
                    $group: {
                        _id: "$department",
                        totalComplaints: { $sum: 1 },
                        resolved: {
                            $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] }
                        },
                        pending: {
                            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] }
                        },
                        inProgress: {
                            $sum: { $cond: [{ $eq: ["$status", "in-progress"] }, 1, 0] }
                        }
                    }
                }
            ]);

            const enrichedPerformance = performance.map(dept => ({
                ...dept,
                resolutionRate: dept.totalComplaints > 0 ? 
                    Math.round((dept.resolved / dept.totalComplaints) * 100) : 0
            }));

            res.json({
                success: true,
                data: { performance: enrichedPerformance }
            });

        } catch (error) {
            console.error('Error fetching performance metrics:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch performance metrics'
            });
        }
    }

    static async getStatsByDateRange(req, res) {
        try {
            const { startDate, endDate } = req.query;

            if (!startDate || !endDate) {
                return res.status(400).json({
                    success: false,
                    error: 'Start date and end date are required'
                });
            }

            const query = {
                submittedAt: {
                    $gte: new Date(startDate),
                    $lte: new Date(endDate)
                }
            };

            const stats = await Complaint.aggregate([
                { $match: query },
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        forest: {
                            $sum: { $cond: [{ $eq: ["$department", "forest"] }, 1, 0] }
                        },
                        wildlife: {
                            $sum: { $cond: [{ $eq: ["$department", "wildlife"] }, 1, 0] }
                        },
                        unassigned: {
                            $sum: { $cond: [{ $eq: ["$department", "unassigned"] }, 1, 0] }
                        },
                        resolved: {
                            $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] }
                        },
                        pending: {
                            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] }
                        },
                        inProgress: {
                            $sum: { $cond: [{ $eq: ["$status", "in-progress"] }, 1, 0] }
                        }
                    }
                }
            ]);

            res.json({
                success: true,
                data: {
                    dateRange: { startDate, endDate },
                    stats: stats[0] || {
                        total: 0,
                        forest: 0,
                        wildlife: 0,
                        unassigned: 0,
                        resolved: 0,
                        pending: 0,
                        inProgress: 0
                    }
                }
            });

        } catch (error) {
            console.error('Error fetching stats by date range:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch stats by date range'
            });
        }
    }

    static async getComplaintsSummary(req, res) {
        try {
            const summary = await Complaint.aggregate([
                {
                    $facet: {
                        byDepartment: [
                            { $group: { _id: "$department", count: { $sum: 1 } } }
                        ],
                        byStatus: [
                            { $group: { _id: "$status", count: { $sum: 1 } } }
                        ],
                        byPriority: [
                            { $group: { _id: "$priority", count: { $sum: 1 } } }
                        ],
                        byType: [
                            { $group: { _id: "$typeOfComplaint", count: { $sum: 1 } } },
                            { $sort: { count: -1 } },
                            { $limit: 10 }
                        ]
                    }
                }
            ]);

            res.json({
                success: true,
                data: { summary: summary[0] }
            });

        } catch (error) {
            console.error('Error fetching complaints summary:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaints summary'
            });
        }
    }

    static async getRecentActivity(req, res) {
        try {
            const limit = parseInt(req.query.limit) || 20;

            const activities = await ActionHistory.find({})
                .populate('complaintId', 'fullName typeOfComplaint location')
                .sort({ timestamp: -1 })
                .limit(limit);

            res.json({
                success: true,
                data: { activities }
            });

        } catch (error) {
            console.error('Error fetching recent activity:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch recent activity'
            });
        }
    }

    static async exportComplaints(req, res) {
        try {
            const { format = 'json', department, status, startDate, endDate } = req.query;

            let query = {};
            if (department && department !== 'all') {
                query.department = department.toLowerCase();
            }
            if (status && status !== 'all') {
                query.status = status.toLowerCase();
            }
            if (startDate && endDate) {
                query.submittedAt = {
                    $gte: new Date(startDate),
                    $lte: new Date(endDate)
                };
            }

            const complaints = await Complaint.find(query)
                .populate('assignedBy', 'firstName lastName')
                .populate('assignedTo', 'firstName lastName')
                .sort({ submittedAt: -1 });

            if (format === 'csv') {
                const csv = [
                    ['ID', 'Name', 'Type', 'Department', 'Status', 'Priority', 'Location', 'Submitted Date'].join(','),
                    ...complaints.map(c => [
                        c._id,
                        c.fullName,
                        c.typeOfComplaint,
                        c.department,
                        c.status,
                        c.priority || 'medium',
                        c.location,
                        c.submittedAt.toISOString()
                    ].join(','))
                ].join('\n');

                res.setHeader('Content-Type', 'text/csv');
                res.setHeader('Content-Disposition', 'attachment; filename=complaints.csv');
                return res.send(csv);
            }

            res.json({
                success: true,
                data: { complaints }
            });

        } catch (error) {
            console.error('Error exporting complaints:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to export complaints'
            });
        }
    }

    static async generateDepartmentReport(req, res) {
        try {
            const report = await Complaint.aggregate([
                {
                    $match: {
                        department: { $in: ['forest', 'wildlife'] }
                    }
                },
                {
                    $group: {
                        _id: "$department",
                        totalComplaints: { $sum: 1 },
                        resolved: {
                            $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] }
                        },
                        pending: {
                            $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] }
                        },
                        inProgress: {
                            $sum: { $cond: [{ $eq: ["$status", "in-progress"] }, 1, 0] }
                        },
                        avgResolutionTime: {
                            $avg: {
                                $cond: [
                                    { $eq: ["$status", "resolved"] },
                                    { $subtract: ["$resolvedAt", "$submittedAt"] },
                                    null
                                ]
                            }
                        }
                    }
                },
                {
                    $project: {
                        department: "$_id",
                        totalComplaints: 1,
                        resolved: 1,
                        pending: 1,
                        inProgress: 1,
                        resolutionRate: {
                            $cond: [
                                { $gt: ["$totalComplaints", 0] },
                                { $multiply: [{ $divide: ["$resolved", "$totalComplaints"] }, 100] },
                                0
                            ]
                        },
                        avgResolutionDays: {
                            $cond: [
                                { $ne: ["$avgResolutionTime", null] },
                                { $divide: ["$avgResolutionTime", 1000 * 60 * 60 * 24] },
                                null
                            ]
                        }
                    }
                }
            ]);

            res.json({
                success: true,
                data: { report }
            });

        } catch (error) {
            console.error('Error generating department report:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to generate department report'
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

module.exports = MainAdminController;