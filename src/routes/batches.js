const express = require('express');
const router = express.Router();
const {
  getBatches,
  getBatch,
  createBatch,
  updateBatch,
  deleteBatch,
  updateBatchStatus,
  getBatchesByCourse,
  enrollStudentInBatch,
  getBatchAttendance
} = require('../controllers/batchController');
const { protect, authorize } = require('../middleware/auth');

// All routes require authentication
router.use(protect);

// Public routes (authenticated)
router.get('/', authorize('admin', 'counselor', 'trainer'), getBatches);
router.get('/:id', authorize('admin', 'counselor', 'trainer'), getBatch);
router.get('/course/:courseId', authorize('admin', 'counselor'), getBatchesByCourse);
router.get('/:id/attendance', authorize('admin', 'counselor', 'trainer'), getBatchAttendance);

// Admin and Counselor only
router.post('/', authorize('admin', 'counselor'), createBatch);
router.put('/:id', authorize('admin', 'counselor'), updateBatch);
router.patch('/:id/status', authorize('admin', 'counselor', 'trainer'), updateBatchStatus);
router.post('/:id/enroll', authorize('admin', 'counselor'), enrollStudentInBatch);

// Admin only
router.delete('/:id', authorize('admin'), deleteBatch);

module.exports = router;