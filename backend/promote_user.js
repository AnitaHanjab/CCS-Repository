const mongoose = require('mongoose');
require('dotenv').config({ path: './.env' });

async function promoteUser(email) {
  try {
    console.log('Connecting to:', process.env.MONGODB_URI);
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    const User = require('./models/User');
    const user = await User.findOneAndUpdate(
      { email: email },
      { role: 'admin', status: 'approved' },
      { new: true }
    );

    if (user) {
      console.log(`User ${email} has been promoted to admin and approved.`);
      console.log(JSON.stringify(user, null, 2));
    } else {
      console.log(`User ${email} not found.`);
    }

    await mongoose.connection.close();
  } catch (error) {
    console.error('Error:', error);
  }
}

// Get email from command line or use a default
const emailToPromote = process.argv[2] || 'lagos.p.bscs@gmail.com';
promoteUser(emailToPromote);
