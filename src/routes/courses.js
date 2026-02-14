const express = require('express');
const router = express.Router();
const {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  getActiveCourses
} = require('../controllers/courseController');
const { protect, authorize } = require('../middleware/auth');

// Public routes
router.get('/active', getActiveCourses);
router.get('/', getCourses);
router.get('/:id', getCourse);

// Protected routes
router.use(protect);

// Admin and Counselor only routes
router.post('/', authorize('admin', 'counselor'), createCourse);
router.put('/:id', authorize('admin', 'counselor'), updateCourse);
router.delete('/:id', authorize('admin'), deleteCourse);

module.exports = router;