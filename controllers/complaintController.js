const Complaint = require('../models/complaintSchema');
const Admin = require('../models/adminSchema');
const Notification = require('../models/notificationSchema');
const ActionHistory = require('../models/actionHistorySchema');
const multer = require('multer');

class complaintController {
    static async submitComplaint(req, res) {
        try {
            console.log('📨 Received complaint submission request');
            console.log('📁 Files received:', req.files ? req.files.length : 0);
            console.log('📝 Body data:', req.body);

            const {
                fullName,
                contactNumber,
                nicNo,
                typeOfComplaint,
                location,
                description  
            } = req.body;

            if (!fullName || !contactNumber || !nicNo || !typeOfComplaint || !location || !description) {
                return res.status(400).json({
                    success: false,
                    error: 'All fields are required'
                });
            }

            if (!req.files || req.files.length === 0) {
                return res.status(400).json({
                    success: false,
                    error: 'At least one image is required'
                });
            }

            const imagePaths = req.files.map(file => {
                console.log('💾 Saved file:', file.path);
                return file.path.replace(/^.*[\\/]/, 'uploads/');
            });

            const complaint = new Complaint({
                fullName,
                contactNumber,
                nicNo,
                typeOfComplaint,
                location,
                description,
                images: imagePaths,
                status: 'pending',
                department: 'unassigned'
            });

            await complaint.save();
            console.log('✅ Complaint saved to database with ID:', complaint._id);

            res.status(201).json({
                success: true,
                message: 'Complaint submitted successfully',
                data: {
                    complaintId: complaint._id,
                    complaint: {
                        _id: complaint._id,
                        fullName: complaint.fullName,
                        contactNumber: complaint.contactNumber,
                        nicNo: complaint.nicNo,
                        typeOfComplaint: complaint.typeOfComplaint,
                        location: complaint.location,
                        description: complaint.description,
                        images: complaint.images,
                        status: complaint.status,
                        department: complaint.department,
                        submittedAt: complaint.submittedAt
                    }
                }
            });

        } catch (error) {
            console.error(' Error submitting complaint:', error);
            
            if (error instanceof multer.MulterError) {
                if (error.code === 'LIMIT_FILE_SIZE') {
                    return res.status(400).json({
                        success: false,
                        error: 'File size too large. Maximum 5MB allowed.'
                    });
                }
                if (error.code === 'LIMIT_FILE_COUNT') {
                    return res.status(400).json({
                        success: false,
                        error: 'Too many files. Maximum 5 images allowed.'
                    });
                }
            }
            
            res.status(500).json({
                success: false,
                error: 'Server error. Please try again.'
            });
        }
    }

    static async getComplaintDetails(req, res) {
        try {
            const complaintId = req.params.id;
            const admin = req.admin;

            const complaint = await Complaint.findById(complaintId)
                .populate('assignedBy assignedTo', 'firstName lastName role');

            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            if (admin.role !== 'MainAdmin') {
                const department = admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';
                if (complaint.department !== department) {
                    return res.status(403).json({
                        success: false,
                        error: 'Access denied. You can only access complaints from your department.'
                    });
                }
            }

            const actionHistory = await ActionHistory.find({ complaintId: complaint._id })
                .sort({ timestamp: -1 });

            res.json({
                success: true,
                data: {
                    complaint,
                    actionHistory
                }
            });

        } catch (error) {
            console.error('Error fetching complaint details:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaint details'
            });
        }
    }

    static async searchComplaints(req, res) {
        try {
            const { q, department, status } = req.query;
            const admin = req.admin;

            if (!q || q.trim() === '') {
                return res.status(400).json({
                    success: false,
                    error: 'Search query is required'
                });
            }

            let query = {
                $or: [
                    { fullName: { $regex: q, $options: 'i' } },
                    { contactNumber: { $regex: q, $options: 'i' } },
                    { nicNo: { $regex: q, $options: 'i' } },
                    { description: { $regex: q, $options: 'i' } },
                    { location: { $regex: q, $options: 'i' } }
                ]
            };

            if (admin.role !== 'MainAdmin') {
                const dept = admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';
                query.department = dept;
            } else if (department && department !== 'All') {
                query.department = department;
            }

            if (status && status !== 'All') {
                query.status = status;
            }

            const complaints = await Complaint.find(query)
                .populate('assignedBy assignedTo', 'firstName lastName role')
                .sort({ createdAt: -1 })
                .limit(50);

            res.status(200).json({
                success: true,
                data: {
                    complaints,
                    count: complaints.length
                }
            });

        } catch (error) {
            console.error('Error searching complaints:', error);
            res.status(500).json({
                success: false,
                error: 'Server error. Please try again.'
            });
        }
    }

    static async getComplaints(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 10;
            const status = req.query.status;
            const department = req.query.department;
            const skip = (page - 1) * limit;

            let query = {};
            if (status && status !== 'All') query.status = status;
            if (department && department !== 'All') query.department = department;

            const complaints = await Complaint.find(query)
                .populate('assignedBy assignedTo', 'firstName lastName role')
                .sort({ createdAt: -1 })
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

    static async getComplaintsByLocation(req, res) {
        try {
            const { location } = req.query;
            const admin = req.admin;

            let query = {};
            if (location) {
                query.location = { $regex: location, $options: 'i' };
            }

            if (admin.role !== 'MainAdmin') {
                const department = admin.role === 'ForestAdmin' ? 'forest' : 'wildlife';
                query.department = department;
            }

            const complaints = await Complaint.find(query)
                .populate('assignedBy assignedTo', 'firstName lastName role')
                .sort({ createdAt: -1 });

            const locationGroups = complaints.reduce((groups, complaint) => {
                const loc = complaint.location;
                if (!groups[loc]) {
                    groups[loc] = [];
                }
                groups[loc].push(complaint);
                return groups;
            }, {});

            res.status(200).json({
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

    static async getComplaintStats(req, res) {
        try {
            const { startDate, endDate } = req.query;

            let matchQuery = {};
            if (startDate && endDate) {
                matchQuery.createdAt = {
                    $gte: new Date(startDate),
                    $lte: new Date(endDate)
                };
            }

            const statistics = await Complaint.aggregate([
                { $match: matchQuery },
                {
                    $group: {
                        _id: null,
                        total: { $sum: 1 },
                        pending: { $sum: { $cond: [{ $eq: ["$status", "pending"] }, 1, 0] } },
                        inProgress: { $sum: { $cond: [{ $eq: ["$status", "in-progress"] }, 1, 0] } },
                        resolved: { $sum: { $cond: [{ $eq: ["$status", "resolved"] }, 1, 0] } }
                    }
                }
            ]);

            const byType = await Complaint.aggregate([
                { $match: matchQuery },
                {
                    $group: {
                        _id: "$typeOfComplaint",
                        count: { $sum: 1 }
                    }
                },
                { $sort: { count: -1 } }
            ]);

            const byDepartment = await Complaint.aggregate([
                { $match: matchQuery },
                {
                    $group: {
                        _id: "$department",
                        count: { $sum: 1 }
                    }
                },
                { $sort: { count: -1 } }
            ]);

            const lastWeek = new Date();
            lastWeek.setDate(lastWeek.getDate() - 7);
            
            const recentComplaints = await Complaint.countDocuments({
                createdAt: { $gte: lastWeek }
            });

            res.json({
                success: true,
                data: {
                    overall: statistics[0] || {
                        total: 0, pending: 0, inProgress: 0, resolved: 0
                    },
                    byType,
                    byDepartment,
                    recentComplaints
                }
            });

        } catch (error) {
            console.error('Error fetching complaint statistics:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch complaint statistics'
            });
        }
    }

    static async updateComplaintStatus(req, res) {
        try {
            const { id } = req.params;
            const { status, notes } = req.body;
            const admin = req.admin;

            const validStatuses = ['pending', 'assigned', 'in-progress', 'resolved', 'rejected'];
            if (!validStatuses.includes(status)) {
                return res.status(400).json({
                    success: false,
                    error: 'Invalid status'
                });
            }

            const complaint = await Complaint.findById(id);
            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            const previousStatus = complaint.status;
            complaint.status = status;
            complaint.updatedAt = new Date();

            await complaint.save();

            await ActionHistory.create({
                complaintId: complaint._id,
                performedBy: admin._id,
                performedByName: `${admin.firstName} ${admin.lastName}`,
                performedByRole: admin.role,
                action: `status_changed_to_${status.replace('-', '_')}`,
                previousValue: previousStatus,
                newValue: status,
                details: notes || `Status changed from ${previousStatus} to ${status}`
            });

            res.json({
                success: true,
                message: 'Complaint status updated successfully',
                data: complaint
            });

        } catch (error) {
            console.error('Error updating complaint status:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update complaint status'
            });
        }
    }

    static async assignComplaint(req, res) {
        try {
            const { id } = req.params;
            const { assignedTo, department } = req.body;
            const admin = req.admin;

            const complaint = await Complaint.findById(id);
            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            const assignedAdmin = await Admin.findById(assignedTo);
            if (!assignedAdmin) {
                return res.status(404).json({
                    success: false,
                    error: 'Assigned admin not found'
                });
            }

            const previousDepartment = complaint.department;
            const previousAssignedTo = complaint.assignedTo;

            complaint.department = department;
            complaint.assignedTo = assignedTo;
            complaint.assignedBy = admin._id;
            complaint.status = 'assigned';
            complaint.assignedAt = new Date();

            await complaint.save();

            await ActionHistory.create({
                complaintId: complaint._id,
                performedBy: admin._id,
                performedByName: `${admin.firstName} ${admin.lastName}`,
                performedByRole: admin.role,
                action: 'complaint_reassigned',
                previousValue: `Dept: ${previousDepartment}, Admin: ${previousAssignedTo}`,
                newValue: `Dept: ${department}, Admin: ${assignedAdmin.firstName} ${assignedAdmin.lastName}`,
                details: `Complaint assigned to ${assignedAdmin.firstName} ${assignedAdmin.lastName} in ${department} department`
            });

            await Notification.create({
                recipientId: assignedTo,
                senderId: admin._id,
                complaintId: complaint._id,
                type: 'new_complaint_assigned',
                title: 'New Complaint Assigned',
                message: `You have been assigned a new ${complaint.typeOfComplaint} complaint from ${complaint.location}`
            });

            res.json({
                success: true,
                message: 'Complaint assigned successfully',
                data: complaint
            });

        } catch (error) {
            console.error('Error assigning complaint:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to assign complaint'
            });
        }
    }

    static async deleteComplaint(req, res) {
        try {
            const { id } = req.params;
            const admin = req.admin;

            const complaint = await Complaint.findById(id);
            if (!complaint) {
                return res.status(404).json({
                    success: false,
                    error: 'Complaint not found'
                });
            }

            if (admin.role !== 'MainAdmin') {
                return res.status(403).json({
                    success: false,
                    error: 'Access denied. Only main admins can delete complaints.'
                });
            }

            await ActionHistory.create({
                complaintId: complaint._id,
                performedBy: admin._id,
                performedByName: `${admin.firstName} ${admin.lastName}`,
                performedByRole: admin.role,
                action: 'complaint_deleted',
                previousValue: JSON.stringify(complaint),
                newValue: null,
                details: 'Complaint permanently deleted from system'
            });

            await Complaint.findByIdAndDelete(id);

            res.json({
                success: true,
                message: 'Complaint deleted successfully'
            });

        } catch (error) {
            console.error('Error deleting complaint:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete complaint'
            });
        }
    }
}

module.exports = complaintController;