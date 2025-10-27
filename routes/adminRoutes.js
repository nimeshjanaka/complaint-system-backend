const express = require('express');
const router = express.Router();
const AdminController = require('../controllers/adminController');
const { authMiddleware, roleMiddleware } = require('../middleware/authMiddleware');


router.post('/login', AdminController.login);


router.get('/test', (req, res) => {
  res.json({
    success: true,
    message: 'Admin routes are working!',
    timestamp: new Date().toISOString()
  });
});


router.use(authMiddleware);

router.get('/profile', AdminController.getProfile);
router.put('/profile', AdminController.updateProfile);
router.post('/change-password', AdminController.changePassword);
router.post('/logout', AdminController.logout);


router.get('/admins', roleMiddleware(['MainAdmin']), AdminController.getAllAdmins);
router.post('/admins', roleMiddleware(['MainAdmin']), AdminController.createAdmin);
router.put('/admins/:id', roleMiddleware(['MainAdmin']), AdminController.updateAdmin);
router.delete('/admins/:id', roleMiddleware(['MainAdmin']), AdminController.deleteAdmin);
router.get('/stats', roleMiddleware(['MainAdmin']), AdminController.getAdminStats);

module.exports = router;