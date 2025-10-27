// scripts/createMainAdmin.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

// Define the Admin schema inline since we're creating a standalone script
const adminSchema = new mongoose.Schema({
    username: {
        type: String,
        required: true,
        unique: true
    },
    email: {
        type: String,
        required: true,
        unique: true
    },
    password: {
        type: String,
        required: true
    },
    firstName: {
        type: String,
        required: true
    },
    lastName: {
        type: String,
        required: true
    },
    role: {
        type: String,
        enum: ['MainAdmin', 'ForestAdmin', 'WildlifeAdmin'],
        default: 'ForestAdmin'
    },
    department: {
        type: String,
        enum: ['Forest', 'Wildlife', 'Other'],
        required: true
    },
    isActive: {
        type: Boolean,
        default: true
    },
    lastLogin: {
        type: Date
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

// Password hashing middleware
adminSchema.pre('save', async function(next) {
    if (!this.isModified('password')) return next();

    try {
        const salt = await bcrypt.genSalt(12);
        this.password = await bcrypt.hash(this.password, salt);
        next();
    } catch (error) {
        next(error);
    }
});

// Password comparison method
adminSchema.methods.comparePassword = async function(candidatePassword) {
    return bcrypt.compare(candidatePassword, this.password);
};

// Remove password from JSON output
adminSchema.methods.toJSON = function() {
    const admin = this.toObject();
    delete admin.password;
    return admin;
};

const Admin = mongoose.model('Admin', adminSchema);

const createMainAdmin = async () => {
    try {
        // Connect to MongoDB
        const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI || 'mongodb://localhost:27017/environment-complaints';
        console.log('🔗 Connecting to MongoDB:', mongoUri);
        
        await mongoose.connect(mongoUri, {
            useNewUrlParser: true,
            useUnifiedTopology: true,
        });
        
        console.log('✅ Connected to MongoDB...');

        // Check if main admin already exists by username
        const existingAdmin = await Admin.findOne({ username: 'mainadmin' });
        if (existingAdmin) {
            console.log('ℹ️  Main Admin already exists:');
            console.log(`   Username: ${existingAdmin.username}`);
            console.log(`   Email: ${existingAdmin.email}`);
            console.log(`   Role: ${existingAdmin.role}`);
            console.log('   You can use these credentials to login.');
            
            // Test the password
            const isPasswordValid = await existingAdmin.comparePassword('admin123');
            console.log(`   Password test: ${isPasswordValid ? '✅ Valid' : '❌ Invalid'}`);
            
            await mongoose.disconnect();
            process.exit(0);
        }

        // Also check by email to avoid duplicates
        const existingByEmail = await Admin.findOne({ email: 'mainadmin@example.com' });
        if (existingByEmail) {
            console.log('⚠️  Admin with email already exists but different username:');
            console.log(`   Username: ${existingByEmail.username}`);
            console.log(`   Email: ${existingByEmail.email}`);
            console.log(`   Role: ${existingByEmail.role}`);
            
            await mongoose.disconnect();
            process.exit(1);
        }

        console.log('👤 Creating Main Admin...');

        // Create main admin with pre-hashed password to ensure it works
        const salt = await bcrypt.genSalt(12);
        const hashedPassword = await bcrypt.hash('admin123', salt);

        const mainAdmin = new Admin({
            username: 'mainadmin',
            email: 'mainadmin@example.com',
            password: hashedPassword, 
            firstName: 'System',
            lastName: 'Administrator',
            role: 'MainAdmin',
            department: 'Other',
            isActive: true
        });

        await mainAdmin.save();
        
        console.log('✅ Main Admin created successfully!');
        console.log('📋 Login Credentials:');
        console.log(`   Username: mainadmin`);
        console.log(`   Email: mainadmin@example.com`);
        console.log(`   Password: admin123`);
        console.log(`   Role: MainAdmin`);
        console.log('\n⚠️  Please change the password after first login!');
        
        // Verify the admin was created and password works
        const verifyAdmin = await Admin.findOne({ username: 'mainadmin' });
        if (verifyAdmin) {
            const passwordValid = await verifyAdmin.comparePassword('admin123');
            console.log(`🔐 Password verification: ${passwordValid ? '✅ SUCCESS' : '❌ FAILED'}`);
        }
        
        await mongoose.disconnect();
        console.log('🚪 MongoDB connection closed.');
        process.exit(0);
    } catch (error) {
        console.error('❌ Error creating main admin:', error.message);
        console.error('Full error:', error);
        await mongoose.disconnect();
        process.exit(1);
    }
};

// Handle script execution
if (require.main === module) {
    createMainAdmin();
}

module.exports = createMainAdmin;