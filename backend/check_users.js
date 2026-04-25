const mongoose = require('mongoose');
require('dotenv').config({ path: './.env' });

async function checkUsers() {
  try {
    console.log('Connecting to:', process.env.MONGODB_URI);
    await mongoose.connect(process.env.MONGODB_URI);
    console.log('Connected to MongoDB');

    const User = require('./models/User');
    const users = await User.find({}, { email: 1, role: 1, status: 1 });
    
    console.log('Total users:', users.length);
    console.log(JSON.stringify(users, null, 2));

    await mongoose.connection.close();
  } catch (error) {
    console.error('Error:', error);
  }
}

checkUsers();
