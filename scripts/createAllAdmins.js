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
    required: true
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

const createAllAdmins = async () => {
  try {
    const mongoUri = process.env.MONGO_URI;
    console.log('🔗 Connecting to MongoDB...');
    
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('✅ Connected to MongoDB\n');

    const admins = [
      {
        username: 'admin',
        email: 'admin@example.com',
        password: 'admin123',
        firstName: 'Main',
        lastName: 'Administrator',
        role: 'MainAdmin',
        department: 'Other'
      },
      {
        username: 'forest',
        email: 'forest@example.com',
        password: 'forest123',
        firstName: 'Forest',
        lastName: 'Admin',
        role: 'ForestAdmin',
        department: 'Forest'
      },
      {
        username: 'wildlife',
        email: 'wildlife@example.com',
        password: 'wildlife123',
        firstName: 'Wildlife',
        lastName: 'Admin',
        role: 'WildlifeAdmin',
        department: 'Wildlife'
      }
    ];

    console.log('👤 Creating/Updating admins...\n');

    for (const adminData of admins) {
      // Check if admin already exists
      let admin = await Admin.findOne({ username: adminData.username });
      
      // Hash password
      const salt = await bcrypt.genSalt(12);
      const hashedPassword = await bcrypt.hash(adminData.password, salt);
      
      if (admin) {
        // Update existing admin
        admin.password = hashedPassword;
        admin.email = adminData.email;
        admin.firstName = adminData.firstName;
        admin.lastName = adminData.lastName;
        admin.role = adminData.role;
        admin.department = adminData.department;
        admin.isActive = true;
        await admin.save();
        console.log(`✅ Updated ${adminData.role}: ${adminData.username}`);
      } else {
        // Create new admin
        admin = new Admin({
          ...adminData,
          password: hashedPassword
        });
        await admin.save();
        console.log(`✅ Created ${adminData.role}: ${adminData.username}`);
      }
    }

    console.log('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('📋 All Admin Credentials:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Main Admin:');
    console.log('  Username: admin');
    console.log('  Password: admin123');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Forest Admin:');
    console.log('  Username: forest');
    console.log('  Password: forest123');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Wildlife Admin:');
    console.log('  Username: wildlife');
    console.log('  Password: wildlife123');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    await mongoose.disconnect();
    console.log('🚪 MongoDB connection closed.');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error:', error.message);
    await mongoose.disconnect();
    process.exit(1);
  }
};

createAllAdmins();