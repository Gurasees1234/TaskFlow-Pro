import mongoose from 'mongoose';
import bcrypt from 'bcrypt';

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    emailVerifiedAt: { type: Date, default: null },
    emailVerificationTokenHash: { type: String, default: null, select: false },
    emailVerificationCodeHash: { type: String, default: null, select: false },
    emailVerificationExpiresAt: { type: Date, default: null, select: false },
    password: { type: String, required: true, minlength: 6 },
    role: {
      type: String,
      enum: ['admin', 'project_manager', 'developer', 'tester'],
      default: 'developer',
    },
    title: { type: String, default: 'Team Member', trim: true },
    avatarUrl: { type: String, default: '' },
    notificationPreferences: {
      assignments: { type: Boolean, default: true },
      mentions: { type: Boolean, default: true },
      comments: { type: Boolean, default: true },
      statusChanges: { type: Boolean, default: true },
      sprintEvents: { type: Boolean, default: true },
      invitations: { type: Boolean, default: true },
    },
  },
  { timestamps: true }
);

userSchema.index(
  { emailVerificationTokenHash: 1 },
  {
    unique: true,
    partialFilterExpression: { emailVerificationTokenHash: { $type: 'string' } },
    name: 'unique_email_verification_token_hash',
  }
);

userSchema.pre('save', async function (next) {
  if (!this.isModified('password')) return next();
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
  next();
});

userSchema.methods.comparePassword = function (candidate) {
  return bcrypt.compare(candidate, this.password);
};

export default mongoose.model('User', userSchema);
