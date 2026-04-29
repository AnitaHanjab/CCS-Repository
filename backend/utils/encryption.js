const crypto = require('crypto');

function mustGetKey(envName) {
  const val = process.env[envName];
  if (!val) throw new Error(`${envName} is required`);
  const buf = Buffer.from(val, 'base64');
  if (buf.length !== 32) throw new Error(`${envName} must be base64 for 32 bytes`);
  return buf;
}

function createDecryptStream(meta, envName = 'FILE_ENCRYPTION_KEY') {
  if (!meta) return null;
  if (meta.v !== 1 || meta.alg !== 'aes-256-gcm') throw new Error('Unsupported encryption metadata');
  const key = mustGetKey(envName);
  const iv = Buffer.from(meta.iv, 'base64');
  const tag = Buffer.from(meta.tag, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return decipher;
}

function encryptString(plaintext, envName = 'FIELD_ENCRYPTION_KEY') {
  if (plaintext === null || plaintext === undefined) return plaintext;
  if (typeof plaintext !== 'string') plaintext = String(plaintext);
  if (plaintext.startsWith('enc:v1:')) return plaintext;

  const key = mustGetKey(envName);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `enc:v1:${iv.toString('base64')}:${ciphertext.toString('base64')}:${tag.toString('base64')}`;
}

function decryptString(value, envName = 'FIELD_ENCRYPTION_KEY') {
  if (value === null || value === undefined) return value;
  if (typeof value !== 'string') return value;
  if (!value.startsWith('enc:v1:')) return value;

  const key = mustGetKey(envName);
  const parts = value.split(':');
  // enc:v1:<ivB64>:<ctB64>:<tagB64>
  if (parts.length !== 5) throw new Error('Invalid encrypted value format');
  const iv = Buffer.from(parts[2], 'base64');
  const ciphertext = Buffer.from(parts[3], 'base64');
  const tag = Buffer.from(parts[4], 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return plaintext.toString('utf8');
}

function encryptBuffer(buf, envName = 'FILE_ENCRYPTION_KEY') {
  const key = mustGetKey(envName);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const ciphertext = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ciphertext,
    meta: {
      v: 1,
      alg: 'aes-256-gcm',
      iv: iv.toString('base64'),
      tag: tag.toString('base64')
    }
  };
}

function decryptBuffer(ciphertext, meta, envName = 'FILE_ENCRYPTION_KEY') {
  if (!meta) return ciphertext;
  if (meta.v !== 1 || meta.alg !== 'aes-256-gcm') throw new Error('Unsupported encryption metadata');
  const key = mustGetKey(envName);
  const iv = Buffer.from(meta.iv, 'base64');
  const tag = Buffer.from(meta.tag, 'base64');
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

module.exports = {
  encryptString,
  decryptString,
  encryptBuffer,
  decryptBuffer,
  createDecryptStream
};

