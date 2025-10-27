const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const adminSchema = new mongoose.Schema(
  {
    username: {
      type: String,
      required: [true, 'Username is required'],
      unique: true,
      trim: true,
      minlength: [3, 'Username must be at least 3 characters long'],
      maxlength: [30, 'Username cannot exceed 30 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      trim: true,
      lowercase: true,
      match: [/.+@.+\..{2,3}/, 'Please enter a valid email'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [6, 'Password must be at least 6 characters long'],
    },
    firstName: {
      type: String,
      required: [true, 'First name is required'],
      trim: true,
      maxlength: [50, 'First name cannot exceed 50 characters'],
    },
    lastName: {
      type: String,
      required: [true, 'Last name is required'],
      trim: true,
      maxlength: [50, 'Last name cannot exceed 50 characters'],
    },
    role: {
      type: String,
      enum: {
        values: ['MainAdmin', 'ForestAdmin', 'WildlifeAdmin'],
        message: 'Role must be MainAdmin, ForestAdmin, or WildlifeAdmin',
      },
      default: 'ForestAdmin',
      required: true,
    },
    department: {
      type: String,
      enum: {
        values: ['Forest', 'Wildlife', 'Other'],
        message: 'Department must be Forest, Wildlife, or Other',
      },
      required: [true, 'Department is required'],
    },
    isActive: { type: Boolean, default: true },
    lastLogin: { type: Date },
  },
  { timestamps: true }
);

adminSchema.index({ username: 1 });
adminSchema.index({ email: 1 });
adminSchema.index({ role: 1 });
adminSchema.index({ department: 1 });
adminSchema.index({ isActive: 1 });

adminSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  try {
    const salt = await bcrypt.genSalt(12);
    this.password = await bcrypt.hash(this.password, salt);
    next();
  } catch (err) {
    next(err);
  }
});

adminSchema.methods.comparePassword = async function (candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

adminSchema.methods.isMainAdmin = function () {
  return this.role === 'MainAdmin';
};
adminSchema.methods.isForestAdmin = function () {
  return this.role === 'ForestAdmin';
};
adminSchema.methods.isWildlifeAdmin = function () {
  return this.role === 'WildlifeAdmin';
};

adminSchema.virtual('fullName').get(function () {
  return `${this.firstName} ${this.lastName}`;
});

adminSchema.methods.toJSON = function () {
  const obj = this.toObject();
  delete obj.password;
  return obj;
};

adminSchema.statics.findActiveAdmins = function () {
  return this.find({ isActive: true });
};
adminSchema.statics.findByRole = function (role) {
  return this.find({ role, isActive: true });
};
adminSchema.statics.findByDepartment = function (department) {
  return this.find({ department, isActive: true });
};

const Admin = mongoose.model('Admin', adminSchema);
module.exports = Admin;
