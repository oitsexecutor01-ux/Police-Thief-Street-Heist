const User = require('../models/User');
const generateToken = require('../utils/generateToken');

const formatUserResponse = (user) => ({
  id: user._id,
  username: user.username,
  email: user.email,
  stats: user.stats,
  createdAt: user.createdAt,
});

/**
 * @desc    Register a new player account
 * @route   POST /api/auth/register
 * @access  Public
 */
const registerUser = async (req, res, next) => {
  const { username, email, password } = req.body;

  if (!username || !email || !password) {
    res.status(400);
    return next(new Error('Please provide username, email, and password'));
  }

  const normalizedEmail = email.trim().toLowerCase();
  const trimmedUsername = username.trim();

  const existingUser = await User.findOne({
    $or: [{ email: normalizedEmail }, { username: trimmedUsername }],
  });

  if (existingUser) {
    res.status(409);
    const conflictField =
      existingUser.email === normalizedEmail ? 'Email' : 'Username';
    return next(new Error(`${conflictField} is already registered`));
  }

  const user = await User.create({
    username: trimmedUsername,
    email: normalizedEmail,
    password,
  });

  return res.status(201).json({
    success: true,
    token: generateToken(user._id),
    user: formatUserResponse(user),
  });
};

/**
 * @desc    Authenticate player and return JWT
 * @route   POST /api/auth/login
 * @access  Public
 */
const loginUser = async (req, res, next) => {
  const { email, password } = req.body;

  if (!email || !password) {
    res.status(400);
    return next(new Error('Please provide email and password'));
  }

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select(
    '+password'
  );

  if (!user || !(await user.matchPassword(password))) {
    res.status(401);
    return next(new Error('Invalid email or password'));
  }

  return res.status(200).json({
    success: true,
    token: generateToken(user._id),
    user: formatUserResponse(user),
  });
};

/**
 * @desc    Get currently authenticated player profile
 * @route   GET /api/auth/me
 * @access  Private
 */
const getMe = async (req, res) => {
  res.status(200).json({
    success: true,
    user: formatUserResponse(req.user),
  });
};

module.exports = {
  registerUser,
  loginUser,
  getMe,
};
