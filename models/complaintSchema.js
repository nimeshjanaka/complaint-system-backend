const mongoose = require('mongoose');

const complaintSchema = new mongoose.Schema(
  {
    fullName: { type: String, required: [true, 'Full name is required'], trim: true },
    contactNumber: { type: String, required: [true, 'Contact number is required'], trim: true },
    nicNo: { type: String, required: [true, 'NIC number is required'], trim: true },
    typeOfComplaint: { type: String, required: [true, 'Type of complaint is required'] },
    location: { type: String, required: [true, 'Location is required'] },
    description: { type: String, required: [true, 'Description is required'] },
    images: [{ type: String }],

    status: {
      type: String,
      enum: ['pending', 'assigned', 'in-progress', 'resolved', 'rejected'],
      default: 'pending',
    },
    department: {
      type: String,
      enum: ['forest', 'wildlife', 'unassigned'],
      default: 'unassigned',
    },
    // priority: {
    //   type: String,
    //   enum: ['low', 'medium', 'high', 'urgent'],
    //   default: 'medium',
    // },

    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', default: null },
    assignedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },

    mainAdminNotes: { type: String, default: '' },
    departmentAdminNotes: { type: String, default: '' },
    submittedAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

complaintSchema.index({ department: 1, status: 1 });
complaintSchema.index({ status: 1 });
complaintSchema.index({ priority: 1 });
complaintSchema.index({ submittedAt: -1 });
complaintSchema.index({ assignedTo: 1 });

complaintSchema.virtual('actions', {
  ref: 'ActionHistory',
  localField: '_id',
  foreignField: 'complaintId',
  options: { sort: { timestamp: -1 } },
});

complaintSchema.virtual('ageInDays').get(function () {
  const now = new Date();
  const submitted = this.submittedAt;
  const diffMs = Math.abs(now.getTime() - submitted.getTime());
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
});

complaintSchema.pre('find', function (next) {
  if (this.options.populateActions) {
    this.populate({ path: 'actions', options: { sort: { timestamp: -1 }, limit: 50 } });
  }
  next();
});

complaintSchema.statics.findByIdWithActions = function (id) {
  return this.findById(id)
    .populate('assignedBy', 'firstName lastName role')
    .populate('assignedTo', 'firstName lastName role')
    .populate({ path: 'actions', options: { sort: { timestamp: -1 } } });
};

complaintSchema.statics.findByDepartmentWithActions = function (department, options = {}) {
  const query = this.find({ department })
    .populate('assignedBy', 'firstName lastName role')
    .populate('assignedTo', 'firstName lastName role')
    .populate({ path: 'actions', options: { sort: { timestamp: -1 }, limit: 10 } });

  if (options.status) query.where('status').equals(options.status);
  if (options.priority) query.where('priority').equals(options.priority);
  if (options.sort) query.sort(options.sort);
  if (options.limit) query.limit(options.limit);
  if (options.skip) query.skip(options.skip);
  return query.exec();
};

const Complaint = mongoose.model('Complaint', complaintSchema);
module.exports = Complaint;
