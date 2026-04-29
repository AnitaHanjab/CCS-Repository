require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const dns = require('dns');
const cors = require('cors');
const authRoutes = require('./routes/auth');
const papersRoutes = require('./routes/papers');
const paperRequestsRoutes = require('./routes/paperRequests');

dns.setServers(['8.8.8.8', '1.1.1.1']); // avoid local resolver ECONNREFUSED for mongodb+srv

const app = express();
const port = process.env.PORT || 3000;

const requiredSecrets = ['JWT_SECRET', 'FIELD_ENCRYPTION_KEY', 'FILE_ENCRYPTION_KEY'];
const missingSecrets = requiredSecrets.filter((k) => !process.env[k]);
if (missingSecrets.length > 0) {
  console.warn(`Missing required secrets: ${missingSecrets.join(', ')}`);
  console.warn('Some security features will not work until these are set.');
}

// Middleware
const corsOptions = {
  // In dev, Vite may pick a different port (5174, 5175, ...), so allow any local dev origin.
  // Keep this limited to localhost/127.0.0.1 only.
  origin: (origin, cb) => {
    if (!origin) return cb(null, true); // non-browser requests
    const allowed =
      origin.startsWith('http://localhost:') ||
      origin.startsWith('http://127.0.0.1:') ||
      origin === 'http://localhost:3000';
    return cb(null, allowed);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'user-role']
};

app.use(cors(corsOptions));
app.use(express.json({ limit: '100mb' }));
app.use(express.urlencoded({ limit: '100mb', extended: true }));

// Connect to MongoDB
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('Connected to MongoDB'))
  .catch(err => console.error('MongoDB connection error:', err));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/papers', papersRoutes);
app.use('/api/paper-requests', paperRequestsRoutes);

app.get('/', (req, res) => {
  res.send('Backend API is running!');
});

app.listen(port, () => {
  console.log(`Server running on port ${port}`);
  console.log(`Visit http://localhost:${port} to see the app`);
});
