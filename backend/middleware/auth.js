const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { writeAudit } = require('../utils/audit');

function getTokenFromRequest(req) {
  const header = req.headers.authorization;
  if (!header) return null;
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  return token;
}

async function requireAuth(req, res, next) {
  try {
    const token = getTokenFromRequest(req);
    if (!token) {
      await writeAudit(req, { action: 'auth.required', result: 'denied' });
      return res.status(401).json({ message: 'Authentication required' });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret) {
      return res.status(500).json({ message: 'Server misconfigured (JWT secret missing)' });
    }

    const payload = jwt.verify(token, secret);
    const user = await User.findById(payload.sub).select('-password');
    if (!user) {
      await writeAudit(req, { action: 'auth.invalid_session', result: 'denied' });
      return res.status(401).json({ message: 'Invalid session' });
    }

    req.user = {
      id: user._id.toString(),
      role: user.role,
      status: user.status
    };
    req.userDoc = user; // optional convenience

    next();
  } catch (error) {
    await writeAudit(req, { action: 'auth.invalid_token', result: 'denied', details: { message: error.message } });
    return res.status(401).json({ message: 'Invalid or expired token' });
  }
}

async function optionalAuth(req, _res, next) {
  try {
    const token = getTokenFromRequest(req);
    if (!token) return next();
    const secret = process.env.JWT_SECRET;
    if (!secret) return next();
    const payload = jwt.verify(token, secret);
    const user = await User.findById(payload.sub).select('-password');
    if (!user) return next();
    req.user = {
      id: user._id.toString(),
      role: user.role,
      status: user.status
    };
    req.userDoc = user;
    return next();
  } catch {
    return next();
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    const role = req.user?.role;
    if (!role || !roles.includes(role)) {
      writeAudit(req, { action: 'authz.role_denied', result: 'denied', details: { required: roles, role } });
      return res.status(403).json({ message: 'Access denied' });
    }
    next();
  };
}

module.exports = { requireAuth, optionalAuth, requireRole };

