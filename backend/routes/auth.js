const router = require('express').Router();
const { register, login, me, forgotPassword, resetPassword } = require('../controllers/authController');
const auth = require('../middleware/auth');

router.post('/register', register);
router.post('/login', login);
router.get('/me', auth, me);

// 👇 Yeh 2 lines honi zaroori hain
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPassword);

module.exports = router;