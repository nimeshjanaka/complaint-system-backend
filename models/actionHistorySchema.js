const mongoose = require('mongoose');

const actionHistorySchema = new mongoose.Schema(
  {
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', required: true, index: true },
    performedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin', required: true },
    performedByName: { type: String, required: true },
    performedByRole: { type: String, required: true },
    action: {
      type: String,
      required: true,
      enum: [
        'assignedtoforest',
        'assignedtowildlife',
        'movedtoforest',
        'movedtowildlife',
        'statuschangedtoassigned',
        'statuschangedtoinprogress',
        'statuschangedtoresolved',
        'statuschangedtorejected',
        'statuschangedtopending',
        'prioritychanged',
        'actionupdateadded',
        'complaintreassigned',
        'complaintdeleted',
        'notesadded',
      ],
    },
    previousValue: { type: String, default: null },
    newValue: { type: String, default: null },
    details: { type: String, default: '' },
    timestamp: { type: Date, default: Date.now, index: true },
  },
  { timestamps: true }
);

actionHistorySchema.index({ complaintId: 1, timestamp: -1 });
actionHistorySchema.index({ performedBy: 1, timestamp: -1 });
actionHistorySchema.index({ action: 1 });

actionHistorySchema.virtual('formattedAction').get(function () {
  const map = {
    assignedtoforest: 'Assigned to Forest Department',
    assignedtowildlife: 'Assigned to Wildlife Department',
    movedtoforest: 'Moved to Forest Department',
    movedtowildlife: 'Moved to Wildlife Department',
    statuschangedtoassigned: 'Status changed to Assigned',
    statuschangedtoinprogress: 'Status changed to In Progress',
    statuschangedtoresolved: 'Status changed to Resolved',
    statuschangedtorejected: 'Status changed to Rejected',
    statuschangedtopending: 'Status changed to Pending',
    prioritychanged: 'Priority changed',
    actionupdateadded: 'Action update added',
    complaintreassigned: 'Complaint reassigned',
    complaintdeleted: 'Complaint deleted',
    notesadded: 'Notes added',
  };
  return map[this.action] || this.action;
});

actionHistorySchema.statics.createAction = function (
  complaintId,
  performedById,
  performedByName,
  performedByRole,
  action,
  previousValue = null,
  newValue = null,
  details = ''
) {
  return this.create({
    complaintId,
    performedBy: performedById,
    performedByName,
    performedByRole,
    action,
    previousValue,
    newValue,
    details,
    timestamp: new Date(),
  });
};

actionHistorySchema.statics.getComplaintHistory = function (complaintId, limit = 50) {
  return this.find({ complaintId })
    .populate('performedBy', 'firstName lastName role')
    .sort({ timestamp: -1 })
    .limit(limit);
};

actionHistorySchema.statics.getAdminActivity = function (adminId, limit = 50) {
  return this.find({ performedBy: adminId })
    .populate('complaintId', 'fullName typeOfComplaint location')
    .sort({ timestamp: -1 })
    .limit(limit);
};

actionHistorySchema.methods.toDisplayFormat = function () {
  return {
    id: this.id,
    action: this.formattedAction,
    performedBy: this.performedByName,
    role: this.performedByRole,
    details: this.details,
    timestamp: this.timestamp,
    previousValue: this.previousValue,
    newValue: this.newValue,
  };
};

const ActionHistory = mongoose.model('ActionHistory', actionHistorySchema);
module.exports = ActionHistory;
