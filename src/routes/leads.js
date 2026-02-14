const express = require('express');
const router = express.Router();
const {
  getLeads,
  getLead,
  createLead,
  updateLead,
  addFollowUp,
  deleteLead,
  getLeadsBySource
} = require('../controllers/leadController');
const { protect, authorize } = require('../middleware/auth');

// Public route (for website form submission)
router.post('/', createLead);

// All routes below require authentication
router.use(protect);

// Get leads by source
router.get('/source/:source', authorize('admin', 'counselor'), getLeadsBySource);

// Standard CRUD routes
router.route('/')
  .get(authorize('admin', 'counselor'), getLeads)
  .post(authorize('admin', 'counselor'), createLead);

router.route('/:id')
  .get(authorize('admin', 'counselor'), getLead)
  .put(authorize('admin', 'counselor'), updateLead)
  .delete(authorize('admin'), deleteLead);

// Follow-up route
router.post('/:id/follow-up', authorize('admin', 'counselor'), addFollowUp);

module.exports = router;