const express = require('express');
const router = express.Router();
const {
  getPayments,
  getPayment,
  createPayment,
  updatePayment,
  deletePayment,
  getPaymentsByEnrollment,
  generateReceipt,
  getPaymentSummary
} = require('../controllers/paymentController');
const { protect, authorize } = require('../middleware/auth');

// All routes require authentication
router.use(protect);
router.post('/', authorize('admin', 'accountant'), createPayment);
// Admin and Accountant only
router.get('/summary', authorize('admin', 'accountant'), getPaymentSummary);
router.put('/:id', authorize('admin', 'accountant'), updatePayment);

// Public routes (authenticated)
router.get('/enrollment/:enrollmentId', authorize('admin', 'accountant', 'counselor'), getPaymentsByEnrollment);
router.get('/', authorize('admin', 'accountant', 'counselor'), getPayments);
router.get('/:id', authorize('admin', 'accountant', 'counselor'), getPayment);
router.get('/:id/receipt', authorize('admin', 'accountant', 'counselor'), generateReceipt);


// Admin only
router.delete('/:id', authorize('admin'), deletePayment);

module.exports = router;