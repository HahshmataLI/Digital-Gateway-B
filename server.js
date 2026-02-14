const dotenv = require('dotenv');
dotenv.config();

const app = require('./src/app');
const connectDB = require('./src/config/database');

const PORT = process.env.PORT || 5000;

// Connect to database
connectDB();

const server = app.listen(PORT, () => {
  console.log(`
  🚀 Digital Gateway CRM Backend
  📍 Environment: ${process.env.NODE_ENV}
  🌐 Server running on: http://localhost:${PORT}
  📊 Health check: http://localhost:${PORT}/health
  🗄️  Database: ${process.env.MONGODB_URI}
  `);
});

// Handle unhandled promise rejections
process.on('unhandledRejection', (err) => {
  console.log(`Error: ${err.message}`);
  server.close(() => process.exit(1));
});