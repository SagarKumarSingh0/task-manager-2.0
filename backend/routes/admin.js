const router = require('express').Router();
const auth = require('../middleware/auth');
const Contact = require('../models/Contact');
const User = require('../models/User');
const Task = require('../models/Task');
const { asyncHandler } = require('../middleware/errorHandler');

// Simple admin check — JWT me role hai
const adminOnly = (req, res, next) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  next();
};

router.use(auth, adminOnly);

// Contact messages
router.get('/contacts', asyncHandler(async (req, res) => {
  const contacts = await Contact.find().sort({ createdAt: -1 }).limit(200);
  res.json(contacts);
}));

// Users list
router.get('/users', asyncHandler(async (req, res) => {
  const users = await User.find().select('-password').sort({ createdAt: -1 }).limit(200);
  res.json(users);
}));

// Stats
router.get('/stats', asyncHandler(async (req, res) => {
  const [users, tasks, contacts, teams] = await Promise.all([
    User.countDocuments(),
    Task.countDocuments(),
    Contact.countDocuments(),
    User.distinct('teamIds').then(t => t.flat().filter(Boolean).length)
  ]);
  res.json({ users, tasks, contacts, teams });
}));

module.exports = router;