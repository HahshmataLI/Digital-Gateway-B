const express = require('express');
const router = express.Router();
const {
  getEnrollments,
  getEnrollment,
  createEnrollment,
  updateEnrollment,
  getEnrollmentStats,
  deleteEnrollment,
  updateEnrollmentStatus,
  getEnrollmentByLead
} = require('../controllers/enrollmentController');
const { protect, authorize } = require('../middleware/auth');

// All routes require authentication
router.use(protect);

// Public routes (authenticated)
router.get('/', authorize('admin', 'counselor', 'accountant'), getEnrollments);
router.get(
  '/stats',
  authorize('admin', 'counselor', 'accountant'),
  getEnrollmentStats
);

router.get('/:id', authorize('admin', 'counselor', 'accountant'), getEnrollment);
router.get('/lead/:leadId', authorize('admin', 'counselor'), getEnrollmentByLead);

// Admin and Counselor only
router.post('/', authorize('admin', 'counselor'), createEnrollment);
router.put('/:id', authorize('admin', 'counselor'), updateEnrollment);
router.patch('/:id/status', authorize('admin', 'counselor'), updateEnrollmentStatus);

// Admin only
router.delete('/:id', authorize('admin'), deleteEnrollment);

module.exports = router;