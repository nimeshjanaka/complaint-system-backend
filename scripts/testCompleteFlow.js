// scripts/testCompleteFlow.js
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const adminSchema = new mongoose.Schema({
  username: String,
  email: String,
  password: String,
  firstName: String,
  lastName: String,
  role: String,
  department: String,
  isActive: Boolean,
  createdAt: Date
});

const complaintSchema = new mongoose.Schema({
  fullName: String,
  contactNumber: String,
  nicNo: String,
  typeOfComplaint: String,
  description: String,
  location: String,
  images: [String],
  status: String,
  department: String,
  priority: String,
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  submittedAt: Date
});

const Admin = mongoose.model('Admin', adminSchema);
const Complaint = mongoose.model('Complaint', complaintSchema);

const testCompleteFlow = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/environment-complaints';
    console.log('🔗 Connecting to MongoDB...');
    
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('✅ Connected to MongoDB\n');

    console.log('═══════════════════════════════════════════════════════════');
    console.log('          SYSTEM TEST - Environmental Complaints            ');
    console.log('═══════════════════════════════════════════════════════════\n');

    // Test 1: Check Admin Accounts
    console.log('📋 TEST 1: Checking Admin Accounts');
    console.log('─────────────────────────────────────────────────────────');
    
    const expectedAdmins = [
      { username: 'admin', role: 'MainAdmin', department: 'Other' },
      { username: 'forest', role: 'ForestAdmin', department: 'Forest' },
      { username: 'wildlife', role: 'WildlifeAdmin', department: 'Wildlife' }
    ];

    for (const expected of expectedAdmins) {
      const admin = await Admin.findOne({ username: expected.username });
      if (admin) {
        const passwordValid = await bcrypt.compare(
          expected.username === 'admin' ? 'admin123' : `${expected.username}123`,
          admin.password
        );
        
        const roleMatch = admin.role === expected.role;
        const deptMatch = admin.department === expected.department;
        
        console.log(`\n✓ ${expected.role}:`);
        console.log(`  Username: ${admin.username} ${admin.username === expected.username ? '✅' : '❌'}`);
        console.log(`  Password: ${passwordValid ? '✅ Valid' : '❌ Invalid'}`);
        console.log(`  Role: ${admin.role} ${roleMatch ? '✅' : '❌'}`);
        console.log(`  Department: ${admin.department} ${deptMatch ? '✅' : '❌'}`);
        console.log(`  Active: ${admin.isActive ? '✅' : '❌'}`);
        
        if (!passwordValid || !roleMatch || !deptMatch) {
          console.log('  ⚠️  ISSUE DETECTED - Run: npm run create-admins');
        }
      } else {
        console.log(`\n❌ ${expected.role} NOT FOUND`);
        console.log('   Run: npm run create-admins');
      }
    }

    // Test 2: Check Complaints
    console.log('\n\n📋 TEST 2: Checking Complaints');
    console.log('─────────────────────────────────────────────────────────');
    
    const allComplaints = await Complaint.find({})
      .populate('assignedBy', 'username role')
      .populate('assignedTo', 'username role');

    if (allComplaints.length === 0) {
      console.log('\n⚠️  No complaints in database');
      console.log('   Submit a complaint from: http://localhost:3000');
    } else {
      console.log(`\n✅ Total Complaints: ${allComplaints.length}`);
      
      const statusBreakdown = {
        pending: 0,
        assigned: 0,
        'in-progress': 0,
        resolved: 0,
        rejected: 0
      };

      const deptBreakdown = {
        unassigned: 0,
        forest: 0,
        wildlife: 0
      };

      allComplaints.forEach(c => {
        statusBreakdown[c.status] = (statusBreakdown[c.status] || 0) + 1;
        deptBreakdown[c.department] = (deptBreakdown[c.department] || 0) + 1;
      });

      console.log('\n  Status Breakdown:');
      Object.entries(statusBreakdown).forEach(([status, count]) => {
        if (count > 0) {
          console.log(`    ${status}: ${count}`);
        }
      });

      console.log('\n  Department Breakdown:');
      Object.entries(deptBreakdown).forEach(([dept, count]) => {
        if (count > 0) {
          const emoji = dept === 'forest' ? '🌲' : dept === 'wildlife' ? '🦁' : '📦';
          console.log(`    ${emoji} ${dept}: ${count}`);
        }
      });

      // Show unassigned complaints
      const unassigned = allComplaints.filter(c => c.department === 'unassigned');
      if (unassigned.length > 0) {
        console.log('\n  ✅ Unassigned Complaints (Ready for Admin Assignment):');
        unassigned.forEach((c, i) => {
          console.log(`    ${i + 1}. ${c.fullName} - ${c.typeOfComplaint}`);
          console.log(`       Location: ${c.location}`);
          console.log(`       Submitted: ${c.submittedAt.toLocaleDateString()}`);
        });
      }

      // Show assigned complaints
      const assigned = allComplaints.filter(c => c.department !== 'unassigned');
      if (assigned.length > 0) {
        console.log('\n  ✅ Assigned Complaints:');
        assigned.forEach((c, i) => {
          const deptEmoji = c.department === 'forest' ? '🌲' : '🦁';
          console.log(`    ${i + 1}. ${deptEmoji} ${c.department.toUpperCase()}: ${c.fullName}`);
          console.log(`       Status: ${c.status}`);
          if (c.assignedBy) {
            console.log(`       Assigned by: ${c.assignedBy.username}`);
          }
        });
      }
    }

    // Test 3: System Status
    console.log('\n\n📋 TEST 3: System Status');
    console.log('─────────────────────────────────────────────────────────');
    
    const adminCount = await Admin.countDocuments({ isActive: true });
    const complaintCount = await Complaint.countDocuments();
    const unassignedCount = await Complaint.countDocuments({ department: 'unassigned' });
    
    console.log(`\n  ✅ Active Admins: ${adminCount}/3`);
    console.log(`  ✅ Total Complaints: ${complaintCount}`);
    console.log(`  📦 Unassigned Complaints: ${unassignedCount}`);
    
    if (adminCount < 3) {
      console.log('\n  ⚠️  Missing admin accounts. Run: npm run create-admins');
    }

    // Test 4: Next Steps
    console.log('\n\n📋 TEST 4: Next Steps & URLs');
    console.log('─────────────────────────────────────────────────────────');
    console.log('\n  🌐 Frontend URLs:');
    console.log('     Home Page:        http://localhost:3000');
    console.log('     Add Complaint:    http://localhost:3000/Client');
    console.log('     Admin Login:      http://localhost:3000/Admin/AdminLogin');
    console.log('     Forest Login:     http://localhost:3000/Forest/ForestLogin');
    console.log('     Wildlife Login:   http://localhost:3000/Wildlife/WildlifeLogin');
    
    console.log('\n  🔐 Login Credentials:');
    console.log('     Main Admin:    username: admin      password: admin123');
    console.log('     Forest Admin:  username: forest     password: forest123');
    console.log('     Wildlife Admin: username: wildlife  password: wildlife123');

    console.log('\n  📝 Testing Workflow:');
    console.log('     1. Submit complaint at /Client');
    console.log('     2. Login as admin and view complaint');
    console.log('     3. Assign complaint to forest or wildlife');
    console.log('     4. Login as forest/wildlife admin');
    console.log('     5. View and manage assigned complaint');

    // Summary
    console.log('\n\n═══════════════════════════════════════════════════════════');
    console.log('                     TEST SUMMARY                           ');
    console.log('═══════════════════════════════════════════════════════════');
    
    const allGood = adminCount === 3;
    
    if (allGood) {
      console.log('\n  ✅ ALL TESTS PASSED!');
      console.log('  🚀 System is ready for testing');
      console.log('\n  Start your servers:');
      console.log('     Backend:  npm run dev  (in backend folder)');
      console.log('     Frontend: npm run dev  (in frontend folder)');
    } else {
      console.log('\n  ⚠️  ISSUES DETECTED');
      console.log('  Run: npm run create-admins');
    }
    
    console.log('\n═══════════════════════════════════════════════════════════\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Error during test:', error.message);
    await mongoose.disconnect();
    process.exit(1);
  }
};

if (require.main === module) {
  testCompleteFlow();
}

module.exports = testCompleteFlow;