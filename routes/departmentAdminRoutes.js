const express = require('express');
const router = express.Router();
const DepartmentAdminController = require('../controllers/departmentAdminController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');


router.use(authMiddleware);
router.use(roleMiddleware(['ForestAdmin', 'WildlifeAdmin']));


router.get('/complaints', DepartmentAdminController.getDepartmentComplaints);
router.get('/complaints/my-complaints', DepartmentAdminController.getMyComplaints);
router.get('/complaints/priority', DepartmentAdminController.getComplaintsByPriority);
router.get('/complaints/location', DepartmentAdminController.getComplaintsByLocation);
router.put('/complaints/:id/status', DepartmentAdminController.updateComplaintStatus);
router.post('/complaints/:id/action-update', DepartmentAdminController.addActionUpdate);
router.post('/complaints/bulk-status-update', DepartmentAdminController.bulkStatusUpdate);
router.put('/complaints/:id/assign-admin', DepartmentAdminController.assignComplaintToAdmin);


router.get('/dashboard/stats', DepartmentAdminController.getDepartmentStats);
router.get('/recent-activity', DepartmentAdminController.getDepartmentActivity);
router.get('/performance-trend', DepartmentAdminController.getDepartmentTrend);
router.put('/update-stats', DepartmentAdminController.updateDepartmentStats);

module.exports = router;