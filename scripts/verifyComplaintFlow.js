// scripts/verifyComplaintFlow.js
const mongoose = require('mongoose');
require('dotenv').config();

const complaintSchema = new mongoose.Schema({
  fullName: String,
  contactNumber: String,
  nicNo: String,
  typeOfComplaint: String,
  description: String,
  location: String,
  images: [String],
  status: {
    type: String,
    enum: ['pending', 'assigned', 'in-progress', 'resolved', 'rejected'],
    default: 'pending'
  },
  department: {
    type: String,
    enum: ['forest', 'wildlife', 'unassigned'],
    default: 'unassigned'
  },
  priority: {
    type: String,
    enum: ['low', 'medium', 'high', 'urgent'],
    default: 'medium'
  },
  assignedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin'
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Admin'
  },
  submittedAt: {
    type: Date,
    default: Date.now
  }
});

const Complaint = mongoose.model('Complaint', complaintSchema);

const verifyComplaintFlow = async () => {
  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/environment-complaints';
    console.log('🔗 Connecting to MongoDB:', mongoUri);
    
    await mongoose.connect(mongoUri, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });
    
    console.log('✅ Connected to MongoDB...\n');

    // Get all complaints
    const allComplaints = await Complaint.find({})
      .populate('assignedBy', 'username role')
      .populate('assignedTo', 'username role');

    console.log('📊 Complaint Statistics:');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`Total Complaints: ${allComplaints.length}`);
    
    const unassigned = allComplaints.filter(c => c.department === 'unassigned');
    const forest = allComplaints.filter(c => c.department === 'forest');
    const wildlife = allComplaints.filter(c => c.department === 'wildlife');
    
    console.log(`Unassigned: ${unassigned.length}`);
    console.log(`Forest Department: ${forest.length}`);
    console.log(`Wildlife Department: ${wildlife.length}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

    if (unassigned.length > 0) {
      console.log('📋 Unassigned Complaints (to be assigned by admin):');
      unassigned.forEach((complaint, index) => {
        console.log(`\n${index + 1}. Complaint ID: ${complaint._id}`);
        console.log(`   Name: ${complaint.fullName}`);
        console.log(`   Type: ${complaint.typeOfComplaint}`);
        console.log(`   Location: ${complaint.location}`);
        console.log(`   Status: ${complaint.status}`);
        console.log(`   Department: ${complaint.department}`);
        console.log(`   Submitted: ${complaint.submittedAt.toLocaleString()}`);
      });
      console.log('\n✅ These complaints are ready for admin assignment!\n');
    }

    if (forest.length > 0) {
      console.log('🌲 Forest Department Complaints:');
      forest.forEach((complaint, index) => {
        console.log(`\n${index + 1}. Complaint ID: ${complaint._id}`);
        console.log(`   Name: ${complaint.fullName}`);
        console.log(`   Status: ${complaint.status}`);
        console.log(`   Assigned By: ${complaint.assignedBy ? complaint.assignedBy.username : 'N/A'}`);
      });
      console.log('');
    }

    if (wildlife.length > 0) {
      console.log('🦁 Wildlife Department Complaints:');
      wildlife.forEach((complaint, index) => {
        console.log(`\n${index + 1}. Complaint ID: ${complaint._id}`);
        console.log(`   Name: ${complaint.fullName}`);
        console.log(`   Status: ${complaint.status}`);
        console.log(`   Assigned By: ${complaint.assignedBy ? complaint.assignedBy.username : 'N/A'}`);
      });
      console.log('');
    }

    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('Complaint Flow:');
    console.log('1. User submits complaint → Status: pending, Department: unassigned');
    console.log('2. Admin logs in and views all unassigned complaints');
    console.log('3. Admin assigns complaint to forest or wildlife department');
    console.log('4. Department admin can view and manage their complaints');
    console.log('5. Admin can also move complaints between departments');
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

if (require.main === module) {
  verifyComplaintFlow();
}

module.exports = verifyComplaintFlow;