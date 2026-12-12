const jwt = require('jsonwebtoken');
const config = require('../config');
const { User, Business } = require('../models');
const { AppError } = require('./errors');

// 1) authenticate: verify the JWT and load the user FROM THE DATABASE.
//    We never trust role/businessId sent by the browser.
async function authenticate(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new AppError(401, 'Login required');

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new AppError(401, 'Invalid or expired token');
  }

  const user = await User.findById(payload.sub);
  if (!user) throw new AppError(401, 'User no longer exists');
  req.user = user;
  next();
}

// 2) requireRole('owner', 'cashier') -> role-based authorization
function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user.role)) throw new AppError(403, 'You do not have permission for this action');
    next();
  };
}

// 3) tenantScope: the ONLY place req.businessId is set for business users.
//    It comes from the logged-in user's record, never from URL/body/query.
async function tenantScope(req, res, next) {
  if (!req.user.businessId) throw new AppError(403, 'No business linked to this account');
  const business = await Business.findById(req.user.businessId);
  if (!business) throw new AppError(403, 'Business not found');
  if (business.status !== 'active') throw new AppError(403, 'This business has been deactivated by the platform admin');
  req.businessId = business._id;
  req.business = business;
  next();
}

function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
  });
}

module.exports = { authenticate, requireRole, tenantScope, signToken };
