const jwt = require('jsonwebtoken');
const { Admin } = require('../models');

const authMiddleware = async (req, res, next) => {
    try {
        console.log('Auth Check - URL:', req.originalUrl);
        
        const authHeader = req.header('Authorization');
        
        if (!authHeader) {
            return res.status(401).json({
                success: false,
                error: 'Access denied. No token provided.'
            });
        }

    
        const token = authHeader.startsWith('Bearer ') 
            ? authHeader.substring(7) 
            : authHeader;
            
        console.log('Token present:', token ? 'Yes' : 'No');

        
        if (!token || token === 'null' || token === 'undefined' || token.trim() === '') {
            return res.status(401).json({
                success: false,
                error: 'Invalid token format.'
            });
        }

        // Verify JWT token
        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        console.log('Token decoded for user:', decoded.adminId);
        
        const admin = await Admin.findById(decoded.adminId).select('-password');
        
        if (!admin) {
            return res.status(401).json({
                success: false,
                error: 'Admin not found.'
            });
        }

        if (!admin.isActive) {
            return res.status(401).json({
                success: false,
                error: 'Account is inactive.'
            });
        }

        console.log('Auth successful:', admin.username, '(' + admin.role + ')');
        req.admin = admin;
        next();

    } catch (error) {
        console.error('Auth error:', error.message);
        
        if (error.name === 'JsonWebTokenError') {
            return res.status(401).json({
                success: false,
                error: 'Invalid token.'
            });
        }
        
        if (error.name === 'TokenExpiredError') {
            return res.status(401).json({
                success: false,
                error: 'Token expired. Please login again.'
            });
        }

        res.status(401).json({
            success: false,
            error: 'Authentication failed.'
        });
    }
};

const roleMiddleware = (allowedRoles) => {
    return (req, res, next) => {
        if (!req.admin) {
            return res.status(401).json({
                success: false,
                error: 'Authentication required.'
            });
        }

        if (!allowedRoles.includes(req.admin.role)) {
            console.log(`Role denied. Has: ${req.admin.role}, Needs: ${allowedRoles.join(', ')}`);
            return res.status(403).json({
                success: false,
                error: 'Insufficient permissions.',
                details: {
                    required: allowedRoles,
                    current: req.admin.role
                }
            });
        }
        next();
    };
};

module.exports = { authMiddleware, roleMiddleware };