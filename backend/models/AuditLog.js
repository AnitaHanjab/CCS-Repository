const mongoose = require('mongoose');

const auditLogSchema = new mongoose.Schema({
  actorId: { type: String },
  actorRole: { type: String },
  action: { type: String, required: true },
  targetType: { type: String },
  targetId: { type: String },
  result: { type: String, enum: ['success', 'failure', 'allowed', 'denied'], required: true },
  route: { type: String },
  method: { type: String },
  ip: { type: String },
  userAgent: { type: String },
  details: { type: mongoose.Schema.Types.Mixed },
  createdAt: { type: Date, default: Date.now }
});

auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1, createdAt: -1 });

module.exports = mongoose.model('AuditLog', auditLogSchema);

