import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import User from '../models/User.js';
import { env } from '../config/env.js';
import { buildAppUrl, sendVerificationEmail } from '../utils/emailService.js';

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const generateVerificationCode = () => String(crypto.randomInt(100000, 1000000));
const VERIFICATION_TTL_MS = 15 * 60 * 1000;

const sendVerificationEmailInBackground = (details, context) => {
  void sendVerificationEmail(details).catch((error) => {
    console.error(`[email] Failed to send ${context} verification email`, error);
  });
};

const createVerificationLink = (rawToken, returnTo) => {
  const url = new URL(buildAppUrl('/verify-email'));
  url.searchParams.set('token', rawToken);
  if (returnTo) url.searchParams.set('returnTo', returnTo);
  return url.toString();
};

const generateToken = (user) => {
  if (!env.jwtSecret) {
    throw new ApiError(500, 'JWT_SECRET is not configured on the server');
  }
  return jwt.sign({ id: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
};

const sanitizeUser = (user) => ({
  id: user._id.toString(),
  _id: user._id.toString(),
  name: user.name,
  email: user.email,
  role: user.role,
  title: user.title || 'Team Member',
  avatarUrl: user.avatarUrl || '',
  notificationPreferences: user.notificationPreferences,
  createdAt: user.createdAt,
  emailVerified: user.emailVerified !== false,
});

export const register = asyncHandler(async (req, res) => {
  const { name, email, password, title, returnTo } = req.body;
  const normalizedEmail = email.trim().toLowerCase();
  const exists = await User.findOne({ email: normalizedEmail });
  if (exists) {
    throw new ApiError(409, 'An account with this email already exists');
  }

  const rawToken = crypto.randomBytes(32).toString('hex');
  const verificationCode = generateVerificationCode();
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
  const verificationUrl = createVerificationLink(rawToken, returnTo);
  const user = await User.create({
    name,
    email: normalizedEmail,
    password,
    role: 'developer',
    title: title || 'Product Contributor',
    emailVerified: false,
    emailVerificationTokenHash: hashToken(rawToken),
    emailVerificationCodeHash: hashToken(verificationCode),
    emailVerificationExpiresAt: expiresAt,
  });

  res.status(201).json({
    success: true,
    verificationPending: true,
    email: user.email,
    message: 'Account created. A verification email is being sent to your address.',
  });

  sendVerificationEmailInBackground(
    {
      to: user.email,
      verificationUrl,
      verificationCode,
      expiresAt,
    },
    'registration'
  );
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  const user = await User.findOne({ email: email.trim().toLowerCase() });
  if (!user) {
    throw new ApiError(401, 'Invalid email or password');
  }
  const match = await user.comparePassword(password);
  if (!match) {
    throw new ApiError(401, 'Invalid email or password');
  }
  if (user.emailVerified === false) {
    throw new ApiError(
      403,
      'Verify your email address before signing in.',
      null,
      'EMAIL_NOT_VERIFIED'
    );
  }
  const token = generateToken(user);
  res.json({
    success: true,
    token,
    user: sanitizeUser(user),
  });
});

export const verifyEmail = asyncHandler(async (req, res) => {
  const { token: rawToken, email, code } = req.body;
  const now = new Date();
  const matchFilter = rawToken
    ? { emailVerificationTokenHash: hashToken(rawToken), emailVerified: false }
    : {
        email: email.trim().toLowerCase(),
        emailVerificationCodeHash: hashToken(code.trim()),
        emailVerified: false,
      };

  const user = await User.findOneAndUpdate(
    {
      ...matchFilter,
      emailVerificationExpiresAt: { $gt: now },
    },
    {
      $set: { emailVerified: true, emailVerifiedAt: now },
      $unset: {
        emailVerificationTokenHash: 1,
        emailVerificationCodeHash: 1,
        emailVerificationExpiresAt: 1,
      },
    },
    { new: true }
  );

  if (user) {
    const authToken = generateToken(user);
    return res.json({
      success: true,
      token: authToken,
      user: sanitizeUser(user),
      message: 'Email address verified successfully.',
    });
  }

  const expiredUser = await User.findOne(matchFilter).select(
    '+emailVerificationTokenHash +emailVerificationCodeHash +emailVerificationExpiresAt'
  );
  if (expiredUser?.emailVerificationExpiresAt <= now) {
    await User.updateOne(
      { _id: expiredUser._id },
      {
        $unset: {
          emailVerificationTokenHash: 1,
          emailVerificationCodeHash: 1,
          emailVerificationExpiresAt: 1,
        },
      }
    );
    throw new ApiError(410, 'This verification code or link has expired. Request a new one.');
  }

  throw new ApiError(400, 'Verification code or link is invalid or has already been used.');
});

export const resendVerificationEmail = asyncHandler(async (req, res) => {
  const email = req.body.email.trim().toLowerCase();
  const genericResponse = {
    success: true,
    message: 'If an unverified account exists for that address, a verification email has been queued.',
  };
  const user = await User.findOne({ email, emailVerified: false }).select(
    '+emailVerificationTokenHash +emailVerificationCodeHash +emailVerificationExpiresAt'
  );

  if (!user) return res.json(genericResponse);

  const rawToken = crypto.randomBytes(32).toString('hex');
  const verificationCode = generateVerificationCode();
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
  const verificationUrl = createVerificationLink(rawToken, req.body.returnTo);
  user.emailVerificationTokenHash = hashToken(rawToken);
  user.emailVerificationCodeHash = hashToken(verificationCode);
  user.emailVerificationExpiresAt = expiresAt;
  await user.save();

  res.json(genericResponse);

  sendVerificationEmailInBackground(
    {
      to: user.email,
      verificationUrl,
      verificationCode,
      expiresAt,
    },
    'resend'
  );
});

export const logout = asyncHandler(async (_req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

export const getProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('-password');
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  res.json({ success: true, user: sanitizeUser(user) });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }

  const { name, email, title, avatarUrl, notificationPreferences } = req.body;
  if (email && email.trim().toLowerCase() !== user.email) {
    const taken = await User.findOne({
      email: email.trim().toLowerCase(),
      _id: { $ne: user._id },
    });
    if (taken) {
      throw new ApiError(409, 'Email is already in use');
    }
    const rawToken = crypto.randomBytes(32).toString('hex');
    const verificationCode = generateVerificationCode();
    const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);
    const verificationUrl = createVerificationLink(rawToken);
    user.email = email.trim().toLowerCase();
    user.emailVerified = false;
    user.emailVerifiedAt = null;
    user.emailVerificationTokenHash = hashToken(rawToken);
    user.emailVerificationCodeHash = hashToken(verificationCode);
    user.emailVerificationExpiresAt = expiresAt;
    await user.save();

    sendVerificationEmailInBackground(
      {
        to: user.email,
        verificationUrl,
        verificationCode,
        expiresAt,
      },
      'profile email change'
    );
    return res.json({
      success: true,
      user: sanitizeUser(user),
      message: 'Verify the new email address to continue using your account.',
    });
  }
  if (name !== undefined) user.name = name;
  if (title !== undefined) user.title = title;
  if (avatarUrl !== undefined) user.avatarUrl = avatarUrl;
  if (notificationPreferences) {
    user.notificationPreferences = {
      ...user.notificationPreferences?.toObject?.(),
      ...notificationPreferences,
    };
  }

  await user.save();
  res.json({ success: true, user: sanitizeUser(user) });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user.id);
  if (!user) {
    throw new ApiError(404, 'User not found');
  }
  const match = await user.comparePassword(currentPassword);
  if (!match) {
    throw new ApiError(401, 'Current password is incorrect');
  }
  user.password = newPassword;
  await user.save();
  res.json({ success: true, message: 'Password updated successfully' });
});
