const mongoose = require('mongoose');
const { encryptString, decryptString } = require('../utils/encryption');

const userSchema = new mongoose.Schema({
  email: {
    type: String,
    required: true,
    unique: true,
    lowercase: true
  },
  password: {
    type: String,
    required: true
  },
  firstName: {
    type: String
  },
  lastName: {
    type: String
  },
  phoneNumber: {
    type: String
  },
  department: {
    type: String,
    enum: ['Computer Science', 'Information Technology', 'Faculty']
  },
  studentId: {
    type: String,
    required: true
  },
  role: {
    type: String,
    enum: ['user', 'moderator', 'admin'],
    default: 'user'
  },
  status: {
    type: String,
    enum: ['pending', 'approved', 'rejected'],
    default: 'pending'
  },
  // Password reset (token is stored hashed; never store raw tokens)
  passwordResetTokenHash: {
    type: String,
    default: null
  },
  passwordResetExpiresAt: {
    type: Date,
    default: null
  }
}, {
  timestamps: true
});

userSchema.pre('save', function (next) {
  try {
    if (this.isModified('phoneNumber') && this.phoneNumber) {
      this.phoneNumber = encryptString(this.phoneNumber, 'FIELD_ENCRYPTION_KEY');
    }
    if (this.isModified('studentId') && this.studentId) {
      this.studentId = encryptString(this.studentId, 'FIELD_ENCRYPTION_KEY');
    }
    next();
  } catch (error) {
    next(error);
  }
});

userSchema.methods.toSafeClient = function () {
  return {
    id: this._id,
    email: this.email,
    role: this.role,
    status: this.status,
    firstName: this.firstName,
    lastName: this.lastName,
    phoneNumber: decryptString(this.phoneNumber, 'FIELD_ENCRYPTION_KEY'),
    department: this.department,
    studentId: decryptString(this.studentId, 'FIELD_ENCRYPTION_KEY')
  };
};

module.exports = mongoose.model('User', userSchema);
