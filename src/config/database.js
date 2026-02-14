const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const conn = await mongoose.connect(process.env.MONGODB_URI);
    
    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📊 Database: ${conn.connection.name}`);
    
    // Create initial admin user if doesn't exist
    await createInitialAdmin();
    
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

const createInitialAdmin = async () => {
  const User = require('../models/User');
  
  try {
    const adminExists = await User.findOne({ email: process.env.ADMIN_EMAIL });
    
    if (!adminExists) {
      // Don't hash here - let the pre-save middleware do it
      await User.create({
        name: process.env.ADMIN_NAME,
        email: process.env.ADMIN_EMAIL,
        password: process.env.ADMIN_PASSWORD, // Store plain text, will be hashed by pre-save
        phone: process.env.ADMIN_PHONE,
        role: 'admin',
        isActive: true
      });
      
      console.log('✅ Initial admin user created');
    } else {
      console.log('✅ Admin user already exists');
    }
  } catch (error) {
    console.error(`❌ Error creating admin user: ${error.message}`);
    console.error(`Full error: ${error.stack}`);
  }
};

module.exports = connectDB;