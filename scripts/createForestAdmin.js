// scripts/createForestAdmin.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const adminSchema = new mongoose.Schema({
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true },
    password: { type: String, required: true },
    firstName: { type: String, required: true },
    lastName: { type: String, required: true },
    role: { type: String, enum: ['MainAdmin', 'ForestAdmin', 'WildlifeAdmin'], default: 'ForestAdmin' },
    department: { type: String, enum: ['Forest', 'Wildlife', 'Other'], required: true },
    isActive: { type: Boolean, default: true },
    lastLogin: { type: Date },
    createdAt: { type: Date, default: Date.now }
});

const Admin = mongoose.model('Admin', adminSchema);

const createForestAdmin = async () => {
    try {
        const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/environment-complaints';
        console.log('🔗 Connecting to MongoDB:', mongoUri);
        
        await mongoose.connect(mongoUri, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        
        console.log('✅ Connected to MongoDB...');

        // Check if forest admin already exists
        const existingAdmin = await Admin.findOne({ username: 'forestadmin' });
        if (existingAdmin) {
            console.log('ℹ️  Forest Admin already exists:');
            console.log(`   Username: ${existingAdmin.username}`);
            console.log(`   Email: ${existingAdmin.email}`);
            console.log(`   Role: ${existingAdmin.role}`);
            await mongoose.disconnect();
            process.exit(0);
        }

        console.log('👤 Creating Forest Admin...');

        const salt = await bcrypt.genSalt(12);
        const hashedPassword = await bcrypt.hash('admin123', salt);

        const forestAdmin = new Admin({
            username: 'forestadmin',
            email: 'forestadmin@example.com',
            password: hashedPassword,
            firstName: 'Forest',
            lastName: 'Administrator',
            role: 'ForestAdmin',
            department: 'Forest',
            isActive: true
        });

        await forestAdmin.save();
        
        console.log('✅ Forest Admin created successfully!');
        console.log('📋 Login Credentials:');
        console.log(`   Username: forestadmin`);
        console.log(`   Email: forestadmin@example.com`);
        console.log(`   Password: admin123`);
        console.log(`   Role: ForestAdmin`);
        
        await mongoose.disconnect();
        console.log('🚪 MongoDB connection closed.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error creating forest admin:', error.message);
        await mongoose.disconnect();
        process.exit(1);
    }
};

if (require.main === module) {
    createForestAdmin();
}

module.exports = createForestAdmin;