const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');
const courseRoutes = require('./routes/courses');
// Import routes
const attendanceRoutes = require('./routes/attendance');

const userRoutes = require('./routes/users');
const authRoutes = require('./routes/auth');
const leadRoutes = require('./routes/leads');
const enrollmentRoutes = require('./routes/enrollments');
const batchRoutes = require('./routes/batches');
const paymentRoutes = require('./routes/payments');
// Import middleware
const errorMiddleware = require('./middleware/error');

const app = express();

// Middleware
app.use(helmet());
const allowedOrigins = [
  'http://localhost:4200', // local dev
  'https://digital-gateway-f.vercel.app/' // deployed frontend
];

app.use(cors({
  origin: function(origin, callback){
    // allow requests with no origin (like mobile apps, Postman)
    if(!origin) return callback(null, true);
    if(allowedOrigins.indexOf(origin) === -1){
      const msg = `The CORS policy for this site does not allow access from the specified Origin.`;
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true
}));

app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/attendance', attendanceRoutes);

app.use('/api/leads', leadRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/enrollments', enrollmentRoutes);
app.use('/api/batches', batchRoutes);
app.use('/api/payments', paymentRoutes);
// Health check
app.get('/health', (req, res) => {
  res.status(200).json({ 
    status: 'OK', 
    message: 'Digital Gateway CRM API is running',
    timestamp: new Date().toISOString()
  });
});

// 404 handler - FIXED FOR EXPRESS 5
// Use a regular function middleware without path pattern
app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: `Route ${req.originalUrl} not found`
  });
});

// Error middleware
app.use(errorMiddleware);

module.exports = app;