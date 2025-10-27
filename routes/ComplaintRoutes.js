const express = require('express');
const router = express.Router();
const complaintController = require('../controllers/complaintController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');
const upload = require('../config/multer');


router.post('/submit', upload.array('images', 5), complaintController.submitComplaint);


router.get('/', authMiddleware, complaintController.getComplaints);
router.get('/search', authMiddleware, complaintController.searchComplaints);
router.get('/location', authMiddleware, complaintController.getComplaintsByLocation);
router.get('/stats', authMiddleware, complaintController.getComplaintStats);
router.get('/:id', authMiddleware, complaintController.getComplaintDetails);

module.exports = router;