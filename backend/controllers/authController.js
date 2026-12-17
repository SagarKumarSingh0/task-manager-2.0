const sendEmail = require('../utils/sendEmail');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { asyncHandler } = require('../middleware/errorHandler');

const JWT_SECRET = process.env.JWT_SECRET || 'supersecretkey';
const JWT_EXPIRES = process.env.JWT_EXPIRES || '7d';

const signToken = (user) =>
  jwt.sign({ id: user._id, name: user.name, role: user.role || 'member' }, JWT_SECRET, { expiresIn: JWT_EXPIRES });

/* ================= REGISTER ================= */
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: 'Name, email and password are required' });
  }
  if (password.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const existing = await User.findOne({ email: email.toLowerCase() });
  if (existing) {
    return res.status(400).json({ error: 'Email already registered' });
  }

  const hashed = await bcrypt.hash(password, 10);
  const role = (process.env.ADMIN_EMAILS || '').split(',').includes(email.toLowerCase()) ? 'admin' : 'member';
  const user = await User.create({ name, email, password: hashed, role });

  const token = signToken(user);
  res.status(201).json({
    token,
    user: { id: user._id, name: user.name, email: user.email, avatar: user.avatarUrl, role: user.role }
  });
});   // 👈 YEH closing bracket missing tha

/* ================= LOGIN ================= */
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    return res.status(400).json({ error: 'Invalid credentials' });
  }

  const ok = await bcrypt.compare(password, user.password);
  if (!ok) {
    return res.status(400).json({ error: 'Invalid credentials' });
  }

  const token = signToken(user);
  res.json({
    token,
    user: { id: user._id, name: user.name, email: user.email, avatar: user.avatarUrl, role: user.role || 'member' }
  });
});

/* ================= ME ================= */
exports.me = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('-password');
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

/* ================= FORGOT PASSWORD (SEND OTP VIA BREVO) ================= */
exports.forgotPassword = asyncHandler(async (req, res) => {
  const { email } = req.body;
  if (!email) return res.status(400).json({ error: 'Email is required' });

  const user = await User.findOne({ email: email.toLowerCase() });
  if (!user) {
    return res.json({ ok: true, message: 'If that email exists, an OTP has been sent.' });
  }

  const otp = Math.floor(100000 + Math.random() * 900000).toString();
  user.resetOtp = otp;
  user.resetOtpExpires = Date.now() + 600000;
  await user.save();

  try {
    await sendEmail({
      email: user.email,
      subject: '🔐 Your Password Reset OTP - TaskFlow PRO',
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 10px;">
          <h2 style="color: #6366F1;">Password Reset Code</h2>
          <p>Hi ${user.name},</p>
          <p>Your OTP for resetting the password is:</p>
          <h1 style="font-size: 32px; letter-spacing: 5px; color: #1E293B; background: #F1F5F9; padding: 10px; text-align: center; border-radius: 8px;">${otp}</h1>
          <p style="font-size: 13px; color: #64748B;">This OTP is valid for 10 minutes.</p>
        </div>
      `,
    });

    console.log("🔐 OTP sent to:", user.email);
    res.json({ ok: true, message: 'OTP sent to your email.' });
  } catch (err) {
    user.resetOtp = undefined;
    user.resetOtpExpires = undefined;
    await user.save();
    console.error("Email send failed:", err.message);
    res.status(500).json({ error: 'Email could not be sent. Try again later.' });
  }
});

/* ================= VERIFY OTP & RESET PASSWORD ================= */
exports.resetPassword = asyncHandler(async (req, res) => {
  const { email, otp, newPassword } = req.body;

  if (!email || !otp || !newPassword) {
    return res.status(400).json({ error: 'Email, OTP and new password are required' });
  }
  if (newPassword.length < 6) {
    return res.status(400).json({ error: 'Password must be at least 6 characters' });
  }

  const user = await User.findOne({
    email: email.toLowerCase(),
    resetOtp: otp,
    resetOtpExpires: { $gt: Date.now() }
  });

  if (!user) {
    return res.status(400).json({ error: 'Invalid or expired OTP' });
  }

  user.password = await bcrypt.hash(newPassword, 10);
  user.resetOtp = undefined;
  user.resetOtpExpires = undefined;
  await user.save();

  res.json({ ok: true, message: 'Password updated successfully.' });
});