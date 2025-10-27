const express = require('express');
const dotenv = require('dotenv');
const { connectDB } = require('./config/db.js');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
require('dotenv').config();

dotenv.config();

const app = express();

// Connect to database
connectDB();

// Middleware
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: false }));

// Serve uploaded files statically
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Import routes
const adminRoutes = require('./routes/adminRoutes');
const complaintRoutes = require('./routes/ComplaintRoutes'); 
const mainAdminRoutes = require('./routes/mainAdminRoutes');
const departmentAdminRoutes = require('./routes/departmentAdminRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

// Use routes - FIXED: Use correct paths
app.use('/api/admin', adminRoutes); // Changed from /api/auth to /api/admin
app.use('/api/complaints', complaintRoutes);
app.use('/api/main-admin', mainAdminRoutes);
app.use('/api/department-admin', departmentAdminRoutes);
app.use('/api/notifications', notificationRoutes);

// Basic route
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Environmental Complaints Management System API',
    version: '1.0.0'
  });
});

// Health check route
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Server is running healthy',
    timestamp: new Date().toISOString(),
    database: mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'
  });
});

// Test admin route
app.get('/api/test-admin', (req, res) => {
  res.json({
    success: true,
    message: 'Admin routes are working!',
    endpoint: '/api/admin/login should be available'
  });
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    success: false,
    error: 'Something went wrong!',
    message: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error'
  });
});

// 404 handler for unmatched routes
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
    path: req.originalUrl,
    availableRoutes: [
      'POST /api/admin/login',
      'GET /api/complaints',
      'POST /api/complaints/submit',
      'GET /api/health'
    ]
  });
});

const PORT = process.env.PORT || 5001;

app.listen(PORT, () => {
  console.log(` Server running on port ${PORT}`);
  console.log(` Environment: ${process.env.NODE_ENV}`);
  console.log(`  Database: ${mongoose.connection.readyState === 1 ? 'Connected' : 'Disconnected'}`);
  console.log(`  Available Routes:`);
  console.log(`   POST /api/admin/login`);
  console.log(`   POST /api/complaints/submit`);
  console.log(`   GET /api/health`);
  console.log(`   GET /api/test-admin`);
});