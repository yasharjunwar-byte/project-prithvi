const jwt = require('jsonwebtoken');
const db = require('../data/database');

const JWT_SECRET = process.env.JWT_SECRET || 'prithvi-secret-environmental-key-2026';

function generateToken(user) {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role
    },
    db.getSigningKey() || JWT_SECRET,
    { expiresIn: '7d' }
  );
}

function sanitizeUser(user) {
  if (!user) return null;
  const { password_hash, email_change_otp, ...safe } = user;
  const xpLevel = db.getXpLevel(safe.xp || 0);
  return {
    ...safe,
    xp_level: xpLevel
  };
}

function requireAuth(req, res, next) {
  let token = null;
  const authHeader = req.headers['authorization'];
  if (authHeader && authHeader.startsWith('Bearer ')) {
    token = authHeader.substring(7).trim();
  } else if (req.query && req.query.token) {
    token = req.query.token;
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Authentication required. No token provided.' });
  }

  try {
    const decoded = jwt.verify(token, db.getSigningKey() || JWT_SECRET);
    const user = db.getById('users', decoded.id);
    if (!user) {
      return res.status(401).json({ success: false, message: 'User account not found or has been removed.' });
    }
    if (user.status === 'suspended') {
      return res.status(403).json({ success: false, message: 'This account has been suspended by an administrator.' });
    }

    req.user = sanitizeUser(user);
    req.rawUser = user;
    next();
  } catch (err) {
    return res.status(401).json({ success: false, message: 'Invalid or expired session token.' });
  }
}

function normalizeRole(role) {
  if (!role) return 'citizen';
  const r = role.toLowerCase();
  if (r === 'school' || r === 'institution') return 'school';
  if (r === 'teacher' || r === 'educator') return 'teacher';
  if (r === 'organisation' || r === 'authority' || r === 'corporation') return 'organisation';
  if (r === 'citizen' || r === 'local_user' || r === 'resident') return 'citizen';
  if (r === 'student') return 'student';
  if (r === 'parent') return 'parent';
  if (r === 'admin') return 'admin';
  return r;
}

function requireRole(...allowedRoles) {
  const normalizedAllowed = allowedRoles.map(r => normalizeRole(r));
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ success: false, message: 'Authentication required.' });
    }
    const userRole = normalizeRole(req.user.role);
    // Admins have overarching access
    if (userRole === 'admin' || normalizedAllowed.includes(userRole)) {
      return next();
    }
    return res.status(403).json({
      success: false,
      message: `Access denied. Requires role in [${allowedRoles.join(', ')}]. Current role: ${req.user.role}`
    });
  };
}

module.exports = {
  JWT_SECRET,
  generateToken,
  sanitizeUser,
  requireAuth,
  requireRole
};
