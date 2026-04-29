const AuditLog = require('../models/AuditLog');

function getIp(req) {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length > 0) return xf.split(',')[0].trim();
  return req.ip;
}

async function writeAudit(req, {
  action,
  result,
  targetType,
  targetId,
  details
}) {
  try {
    const actorId = req.user?.id;
    const actorRole = req.user?.role;

    await AuditLog.create({
      actorId,
      actorRole,
      action,
      targetType,
      targetId,
      result,
      route: req.originalUrl,
      method: req.method,
      ip: getIp(req),
      userAgent: req.headers['user-agent'],
      details
    });
  } catch (error) {
    // Never block request processing on audit logging
    console.warn('Audit log failed:', error.message);
  }
}

module.exports = { writeAudit };

