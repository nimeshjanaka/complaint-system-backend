
const { Admin } = require('../models');
const jwt = require('jsonwebtoken');

class AdminController {

    static async login(req, res) {
        try {
            console.log('Login request received:', req.body);
            
            const { username, password } = req.body; 

            if (!username || !password) { 
                console.log(' Missing username or password'); 
                return res.status(400).json({
                    success: false,
                    error: 'Username and password are required' 
                });
            }

           
            console.log(' Searching for admin with username:', username); 
            const admin = await Admin.findOne({ username, isActive: true }); 
            
            if (!admin) {
                console.log(' Admin not found or inactive:', username); 
                return res.status(401).json({
                    success: false,
                    error: 'Invalid credentials'
                });
            }

            console.log(' Admin found:', admin.username); 
            console.log(' Verifying password...');

          
            const isPasswordValid = await admin.comparePassword(password);
            console.log('Password valid:', isPasswordValid);
            
            if (!isPasswordValid) {
                console.log(' Invalid password for admin:', username); 
                return res.status(401).json({
                    success: false,
                    error: 'Invalid credentials'
                });
            }

           
            admin.lastLogin = new Date();
            await admin.save();

           
            const token = jwt.sign(
                { 
                    adminId: admin._id, 
                    role: admin.role,
                    department: admin.department 
                },
                process.env.JWT_SECRET || 'aef0cc3ed4d21c1470f9615879aeece363e82e9d32fc83e31b74d643f5af32824191ba41a27139ae6f2c961031bb37ec4c7ba8689e5bf6d7926a5d6d44fb16da',
                { expiresIn: '24h' }
            );

            console.log('Login successful for:', admin.username); 
            
            res.json({
                success: true,
                message: 'Login successful',
                data: {
                    token,
                    admin: {
                        id: admin._id,
                        username: admin.username,
                        email: admin.email,
                        firstName: admin.firstName,
                        lastName: admin.lastName,
                        role: admin.role,
                        department: admin.department,
                        lastLogin: admin.lastLogin
                    }
                }
            });

        } catch (error) {
            console.error('💥 Login error:', error);
            res.status(500).json({
                success: false,
                error: 'Server error during login'
            });
        }
    }

 
    static async getProfile(req, res) {
        try {
            const admin = await Admin.findById(req.admin._id).select('-password');
            
            res.json({
                success: true,
                data: { admin }
            });

        } catch (error) {
            console.error('Error fetching profile:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch profile'
            });
        }
    }

  
    static async updateProfile(req, res) {
        try {
            const { firstName, lastName, email, username } = req.body; 
            const adminId = req.admin._id;

            const admin = await Admin.findById(adminId);
            if (!admin) {
                return res.status(404).json({
                    success: false,
                    error: 'Admin not found'
                });
            }

            // Check if email is already taken by another admin
            if (email && email !== admin.email) {
                const existingAdmin = await Admin.findOne({ email, _id: { $ne: adminId } });
                if (existingAdmin) {
                    return res.status(400).json({
                        success: false,
                        error: 'Email is already taken'
                    });
                }
                admin.email = email;
            }

          
            if (username && username !== admin.username) {
                const existingAdmin = await Admin.findOne({ username, _id: { $ne: adminId } });
                if (existingAdmin) {
                    return res.status(400).json({
                        success: false,
                        error: 'Username is already taken'
                    });
                }
                admin.username = username;
            }

            if (firstName) admin.firstName = firstName;
            if (lastName) admin.lastName = lastName;

            await admin.save();

            res.json({
                success: true,
                message: 'Profile updated successfully',
                data: { admin: admin.toJSON() }
            });

        } catch (error) {
            console.error('Error updating profile:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update profile'
            });
        }
    }

    
    static async changePassword(req, res) {
        try {
            const { currentPassword, newPassword } = req.body;
            const adminId = req.admin._id;

            if (!currentPassword || !newPassword) {
                return res.status(400).json({
                    success: false,
                    error: 'Current password and new password are required'
                });
            }

            if (newPassword.length < 6) {
                return res.status(400).json({
                    success: false,
                    error: 'New password must be at least 6 characters long'
                });
            }

            const admin = await Admin.findById(adminId);
            if (!admin) {
                return res.status(404).json({
                    success: false,
                    error: 'Admin not found'
                });
            }

            
            const isCurrentPasswordValid = await admin.comparePassword(currentPassword);
            if (!isCurrentPasswordValid) {
                return res.status(400).json({
                    success: false,
                    error: 'Current password is incorrect'
                });
            }

            
            admin.password = newPassword;
            await admin.save();

            res.json({
                success: true,
                message: 'Password changed successfully'
            });

        } catch (error) {
            console.error('Error changing password:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to change password'
            });
        }
    }

    
    static async getAllAdmins(req, res) {
        try {
            const page = parseInt(req.query.page) || 1;
            const limit = parseInt(req.query.limit) || 10;
            const role = req.query.role;
            const department = req.query.department;
            const skip = (page - 1) * limit;

            let query = {};
            if (role && role !== 'all') query.role = role;
            if (department && department !== 'all') query.department = department;

            const admins = await Admin.find(query)
                .select('-password')
                .sort({ createdAt: -1 })
                .skip(skip)
                .limit(limit);

            const total = await Admin.countDocuments(query);

            res.json({
                success: true,
                data: {
                    admins,
                    pagination: {
                        current: page,
                        pages: Math.ceil(total / limit),
                        total
                    }
                }
            });

        } catch (error) {
            console.error('Error fetching admins:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch admins'
            });
        }
    }

   
    static async createAdmin(req, res) {
        try {
            const {
                username, 
                email,
                password,
                firstName,
                lastName,
                role,
                department
            } = req.body;

            
            if (!username || !email || !password || !firstName || !lastName || !role || !department) {
                return res.status(400).json({
                    success: false,
                    error: 'All fields are required including username' 
                });
            }

            if (password.length < 6) {
                return res.status(400).json({
                    success: false,
                    error: 'Password must be at least 6 characters long'
                });
            }

            
            const existingAdmin = await Admin.findOne({
                $or: [{ username }, { email }]
            });

            if (existingAdmin) {
                return res.status(400).json({
                    success: false,
                    error: 'Username or email already exists' 
                });
            }

            const admin = new Admin({
                username, 
                email,
                password,
                firstName,
                lastName,
                role,
                department
            });

            await admin.save();

            res.status(201).json({
                success: true,
                message: 'Admin created successfully',
                data: { admin: admin.toJSON() }
            });

        } catch (error) {
            console.error('Error creating admin:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to create admin'
            });
        }
    }

   
    static async updateAdmin(req, res) {
        try {
            const adminId = req.params.id;
            const updates = req.body;

            
            delete updates.password;

            
            if (updates.username) {
                const existingAdmin = await Admin.findOne({ 
                    username: updates.username, 
                    _id: { $ne: adminId } 
                });
                if (existingAdmin) {
                    return res.status(400).json({
                        success: false,
                        error: 'Username is already taken'
                    });
                }
            }

            const admin = await Admin.findByIdAndUpdate(
                adminId,
                updates,
                { new: true, runValidators: true }
            ).select('-password');

            if (!admin) {
                return res.status(404).json({
                    success: false,
                    error: 'Admin not found'
                });
            }

            res.json({
                success: true,
                message: 'Admin updated successfully',
                data: { admin }
            });

        } catch (error) {
            console.error('Error updating admin:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to update admin'
            });
        }
    }

    
    static async deleteAdmin(req, res) {
        try {
            const adminId = req.params.id;

            
            if (adminId === req.admin._id.toString()) {
                return res.status(400).json({
                    success: false,
                    error: 'Cannot delete your own account'
                });
            }

            const admin = await Admin.findByIdAndUpdate(
                adminId,
                { isActive: false },
                { new: true }
            ).select('-password');

            if (!admin) {
                return res.status(404).json({
                    success: false,
                    error: 'Admin not found'
                });
            }

            res.json({
                success: true,
                message: 'Admin deactivated successfully',
                data: { admin }
            });

        } catch (error) {
            console.error('Error deleting admin:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to delete admin'
            });
        }
    }

    
    static async getAdminStats(req, res) {
        try {
            const totalAdmins = await Admin.countDocuments();
            const activeAdmins = await Admin.countDocuments({ isActive: true });
            const mainAdmins = await Admin.countDocuments({ role: 'MainAdmin' });
            const forestAdmins = await Admin.countDocuments({ role: 'ForestAdmin' });
            const wildlifeAdmins = await Admin.countDocuments({ role: 'WildlifeAdmin' });

            
            const twentyFourHoursAgo = new Date();
            twentyFourHoursAgo.setHours(twentyFourHoursAgo.getHours() - 24);
            const recentLogins = await Admin.countDocuments({
                lastLogin: { $gte: twentyFourHoursAgo }
            });

            res.json({
                success: true,
                data: {
                    totalAdmins,
                    activeAdmins,
                    inactiveAdmins: totalAdmins - activeAdmins,
                    mainAdmins,
                    forestAdmins,
                    wildlifeAdmins,
                    recentLogins
                }
            });

        } catch (error) {
            console.error('Error fetching admin stats:', error);
            res.status(500).json({
                success: false,
                error: 'Failed to fetch admin statistics'
            });
        }
    }

    // Logout
    static async logout(req, res) {
        try {
            
            res.json({
                success: true,
                message: 'Logout successful'
            });

        } catch (error) {
            console.error('Logout error:', error);
            res.status(500).json({
                success: false,
                error: 'Server error during logout'
            });
        }
    }
}

module.exports = AdminController;