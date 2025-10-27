// scripts/createWildlifeAdmin.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const adminSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    role: { 
        type: String, 
        enum: ['MainAdmin', 'ForestAdmin', 'WildlifeAdmin'], 
        default: 'WildlifeAdmin' 
    },
    department: { 
        type: String, 
        enum: ['Forest', 'Wildlife', 'Other'], 
        required: true 
    },
    isActive: { type: Boolean, default: true },
    lastLogin: { type: Date },
    createdAt: { type: Date, default: Date.now }
});

const Admin = mongoose.model('Admin', adminSchema);

const createWildlifeAdmin = async () => {
    try {
        const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/environment-complaints';
        console.log('Connecting to MongoDB:', mongoUri);
        
        await mongoose.connect(mongoUri, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        
        console.log('Connected to MongoDB...');

        // Check if wildlife admin already exists
        const existingAdmin = await Admin.findOne({ username: 'wildlifeadmin' });
        if (existingAdmin) {
            console.log('Wildlife Admin already exists:');
            console.log('   Username:', existingAdmin.username);
            console.log('   Email:', existingAdmin.email);
            console.log('   Role:', existingAdmin.role);
            console.log('   You can use these credentials to login.');
            await mongoose.disconnect();
            process.exit(0);
        }

        console.log('Creating Wildlife Admin...');

        const salt = await bcrypt.genSalt(12);
        const hashedPassword = await bcrypt.hash('admin123', salt);

        const wildlifeAdmin = new Admin({
            username: 'wildlifeadmin',
            email: 'wildlifeadmin@example.com',
            password: hashedPassword,
            firstName: 'Wildlife',
            lastName: 'Administrator',
            role: 'WildlifeAdmin',
            department: 'Wildlife',
            isActive: true
        });

        await wildlifeAdmin.save();
        
        console.log('Wildlife Admin created successfully!');
        console.log('Login Credentials:');
        console.log('   Username: wildlifeadmin');
        console.log('   Email: wildlifeadmin@example.com');
        console.log('   Password: admin123');
        console.log('   Role: WildlifeAdmin');
        console.log('   Department: Wildlife');
        console.log('\nPlease change the password after first login!');
        
        await mongoose.disconnect();
        console.log('MongoDB connection closed.');
        process.exit(0);
    } catch (error) {
        console.error('Error creating wildlife admin:', error.message);
        console.error('Full error:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
};

if (require.main === module) {
    createWildlifeAdmin();
}

module.exports = createWildlifeAdmin;