const express = require('express');
const router = express.Router();
const MainAdminController = require('../controllers/MainAdminController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');

// CRITICAL: Apply authentication and role middleware to ALL routes
// Make sure MainAdmin role is allowed for all routes
const mainAdminAuth = [authMiddleware, roleMiddleware(['MainAdmin'])];

// Dashboard and Stats Routes
router.get('/dashboard/stats', mainAdminAuth, MainAdminController.getDashboardStats);
router.get('/performance-metrics', mainAdminAuth, MainAdminController.getPerformanceMetrics);
router.get('/stats/date-range', mainAdminAuth, MainAdminController.getStatsByDateRange);
router.get('/complaints/summary', mainAdminAuth, MainAdminController.getComplaintsSummary);
router.get('/recent-activity', mainAdminAuth, MainAdminController.getRecentActivity);

// Complaint Management Routes
router.get('/complaints', mainAdminAuth, MainAdminController.getAllComplaints);
router.put('/complaints/:id/assign', mainAdminAuth, MainAdminController.assignComplaint);
router.put('/complaints/bulk-assign', mainAdminAuth, MainAdminController.bulkAssignComplaints);
router.put('/complaints/:id/move', mainAdminAuth, MainAdminController.moveComplaint);
router.put('/complaints/:id/priority', mainAdminAuth, MainAdminController.updateComplaintPriority);

// Export and Reporting Routes
router.get('/export/complaints', mainAdminAuth, MainAdminController.exportComplaints);
router.get('/reports/department', mainAdminAuth, MainAdminController.generateDepartmentReport);

module.exports = router;