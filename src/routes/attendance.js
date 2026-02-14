const express = require('express');
const router = express.Router();
const {
  markBatchAttendance,
  getBatchAttendance,
  getAttendanceReport
} = require('../controllers/attendanceController');
const { protect, authorize } = require('../middleware/auth');

// All routes require authentication
router.use(protect);

// Batch attendance routes
router.get('/batch/:batchId', authorize('admin', 'trainer', 'counselor'), getBatchAttendance);
router.post('/batch/:batchId', authorize('admin', 'trainer'), markBatchAttendance);
router.get('/report/:batchId', authorize('admin', 'trainer'), getAttendanceReport);

module.exports = router;