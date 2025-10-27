const mongoose = require('mongoose');


const Admin = require('./adminSchema');
const Complaint = require('./complaintSchema');
const Notification = require('./notificationSchema');
const ActionHistory = require('./actionHistorySchema');


const departmentStatsSchema = new mongoose.Schema({
    department: {
        type: String,
        enum: ['forest', 'wildlife'],
        required: true
    },
    date: {
        type: Date,
        required: true
    },
    totalComplaints: {
        type: Number,
        default: 0
    },
    pendingComplaints: {
        type: Number,
        default: 0
    },
    inProgressComplaints: {
        type: Number,
        default: 0
    },
    resolvedComplaints: {
        type: Number,
        default: 0
    },
    rejectedComplaints: {
        type: Number,
        default: 0
    },
    averageResolutionTime: {
        type: Number,
        default: 0
    }
}, {
    timestamps: true
});

departmentStatsSchema.index({ department: 1, date: 1 }, { unique: true });

departmentStatsSchema.statics.getOrCreate = async function(department, date) {
    let stats = await this.findOne({ department, date });
    if (!stats) {
        stats = await this.create({ department, date });
    }
    return stats;
};

const DepartmentStats = mongoose.model('DepartmentStats', departmentStatsSchema);


module.exports = {
    Admin,
    Complaint,
    Notification,
    ActionHistory,
    DepartmentStats
};