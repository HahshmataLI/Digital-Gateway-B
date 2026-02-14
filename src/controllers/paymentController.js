const Payment = require('../models/Payment');
const Enrollment = require('../models/Enrollment');

// @desc    Get all payments
// @route   GET /api/payments
// @access  Private (Admin, Accountant, Counselor)
const getPayments = async (req, res) => {
  try {
    const { 
      enrollment, 
      status, 
      paymentMode, 
      startDate, 
      endDate,
      search,
      page = 1,
      limit = 10
    } = req.query;

    const query = { isActive: true };

    // Filters
    if (enrollment) query.enrollment = enrollment;
    if (status) query.status = status;
    if (paymentMode) query.paymentMode = paymentMode;
    
    // Date range filter
    if (startDate || endDate) {
      query.paymentDate = {};
      if (startDate) query.paymentDate.$gte = new Date(startDate);
      if (endDate) query.paymentDate.$lte = new Date(endDate);
    }

    // Search by payment number or receipt number
    if (search) {
      query.$or = [
        { paymentNumber: { $regex: search, $options: 'i' } },
        { receiptNumber: { $regex: search, $options: 'i' } }
      ];
    }

    // Role-based access
    if (req.user.role === 'counselor') {
      const enrollments = await Enrollment.find({ 
        enrolledBy: req.user._id 
      }).select('_id');
      query.enrollment = { $in: enrollments.map(e => e._id) };
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const payments = await Payment.find(query)
      .populate('enrollment', 'enrollmentNumber student.name fees')
      .populate('receivedBy', 'name email')
      .sort('-paymentDate')
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Payment.countDocuments(query);

    // Calculate totals
    const totals = await Payment.aggregate([
      { $match: query },
      { $group: {
        _id: null,
        totalAmount: { $sum: '$amount' },
        count: { $sum: 1 }
      }}
    ]);

    res.status(200).json({
      success: true,
      count: payments.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      data: payments,
      summary: totals[0] || { totalAmount: 0, count: 0 }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get single payment
// @route   GET /api/payments/:id
// @access  Private
const getPayment = async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id)
      .populate({
        path: 'enrollment',
        populate: [
          { path: 'course', select: 'name code' },
          { path: 'batch', select: 'name batchNumber' },
          { path: 'student', select: 'name email phone' }
        ]
      })
      .populate('receivedBy', 'name email');

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    res.status(200).json({
      success: true,
      data: payment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Create new payment
// @route   POST /api/payments
// @access  Private (Admin, Accountant, Counselor)
const createPayment = async (req, res) => {
  try {
    const { enrollment: enrollmentId, amount } = req.body;

    // Check if enrollment exists
    const enrollment = await Enrollment.findById(enrollmentId);
    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Validate payment amount doesn't exceed due amount
    if (amount > enrollment.fees.dueAmount) {
      return res.status(400).json({
        success: false,
        message: `Payment amount (Rs ${amount}) exceeds due amount (Rs ${enrollment.fees.dueAmount})`
      });
    }

    const paymentData = {
      ...req.body,
      receivedBy: req.user._id,
      status: 'success'
    };

    const payment = await Payment.create(paymentData);

    const populatedPayment = await Payment.findById(payment._id)
      .populate('enrollment', 'enrollmentNumber student.name')
      .populate('receivedBy', 'name email');

    res.status(201).json({
      success: true,
      message: 'Payment recorded successfully',
      data: populatedPayment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update payment
// @route   PUT /api/payments/:id
// @access  Private (Admin, Accountant)
const updatePayment = async (req, res) => {
  try {
    let payment = await Payment.findById(req.params.id);

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    // Don't allow updating refunded payments
    if (payment.status === 'refunded') {
      return res.status(400).json({
        success: false,
        message: 'Cannot update refunded payment'
      });
    }

    // If amount is being updated, validate against enrollment due amount
    if (req.body.amount && req.body.amount !== payment.amount) {
      const enrollment = await Enrollment.findById(payment.enrollment);
      const otherPaymentsTotal = await Payment.aggregate([
        { 
          $match: { 
            enrollment: payment.enrollment,
            _id: { $ne: payment._id },
            status: 'success'
          }
        },
        { $group: { _id: null, total: { $sum: '$amount' } } }
      ]);

      const paidAmount = otherPaymentsTotal[0]?.total || 0;
      const newTotalPaid = paidAmount + req.body.amount;

      if (newTotalPaid > enrollment.fees.finalAmount) {
        return res.status(400).json({
          success: false,
          message: `Total payment (Rs ${newTotalPaid}) exceeds course fee (Rs ${enrollment.fees.finalAmount})`
        });
      }
    }

    payment = await Payment.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedBy: req.user._id },
      { new: true, runValidators: true }
    ).populate('enrollment', 'enrollmentNumber student.name')
     .populate('receivedBy', 'name email');

    res.status(200).json({
      success: true,
      message: 'Payment updated successfully',
      data: payment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Delete payment (soft delete)
// @route   DELETE /api/payments/:id
// @access  Private/Admin only
const deletePayment = async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    // Soft delete
    payment.isActive = false;
    await payment.save();

    // Update enrollment payment status
    const enrollment = await Enrollment.findById(payment.enrollment);
    if (enrollment) {
      enrollment.fees.paidAmount -= payment.amount;
      enrollment.fees.dueAmount = enrollment.fees.finalAmount - enrollment.fees.paidAmount;
      
      if (enrollment.fees.paidAmount === 0) {
        enrollment.fees.paymentStatus = 'pending';
        enrollment.enrollmentStatus = 'pending';
      } else if (enrollment.fees.paidAmount < enrollment.fees.finalAmount) {
        enrollment.fees.paymentStatus = 'partial';
      }
      
      await enrollment.save();
    }

    res.status(200).json({
      success: true,
      message: 'Payment deleted successfully'
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get payments by enrollment
// @route   GET /api/payments/enrollment/:enrollmentId
// @access  Private
const getPaymentsByEnrollment = async (req, res) => {
  try {
    const payments = await Payment.find({
      enrollment: req.params.enrollmentId,
      isActive: true
    })
      .populate('receivedBy', 'name email')
      .sort('-paymentDate');

    const totalAmount = payments
      .filter(p => p.status === 'success')
      .reduce((sum, p) => sum + p.amount, 0);

    res.status(200).json({
      success: true,
      count: payments.length,
      totalAmount,
      data: payments
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Generate receipt
// @route   GET /api/payments/:id/receipt
// @access  Private
const generateReceipt = async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id)
      .populate({
        path: 'enrollment',
        populate: [
          { path: 'course', select: 'name code' },
          { path: 'student', select: 'name email phone address' },
          { path: 'enrolledBy', select: 'name' }
        ]
      })
      .populate('receivedBy', 'name');

    if (!payment) {
      return res.status(404).json({
        success: false,
        message: 'Payment not found'
      });
    }

    // Format receipt data
    const receipt = {
      receiptNumber: payment.receiptNumber,
      paymentNumber: payment.paymentNumber,
      date: payment.paymentDate,
      student: payment.enrollment.student,
      course: payment.enrollment.course,
      amount: payment.amount,
      amountInWords: numberToWords(payment.amount),
      paymentMode: payment.paymentMode,
      transactionReference: payment.transactionDetails?.reference,
      receivedBy: payment.receivedBy.name,
      timestamp: new Date().toISOString()
    };

    res.status(200).json({
      success: true,
      data: receipt
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// Helper function to convert number to words
const numberToWords = (num) => {
  // Simple implementation - in production, use a library
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  const teens = ['Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  
  // This is a simplified version
  return `${num} Rupees Only`;
};

// @desc    Get payment summary
// @route   GET /api/payments/summary
// @access  Private (Admin, Accountant)
const getPaymentSummary = async (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const matchStage = { status: 'success', isActive: true };
    
    if (startDate || endDate) {
      matchStage.paymentDate = {};
      if (startDate) matchStage.paymentDate.$gte = new Date(startDate);
      if (endDate) matchStage.paymentDate.$lte = new Date(endDate);
    }

    const summary = await Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: {
            year: { $year: '$paymentDate' },
            month: { $month: '$paymentDate' },
            paymentMode: '$paymentMode'
          },
          totalAmount: { $sum: '$amount' },
          count: { $sum: 1 }
        }
      },
      { $sort: { '_id.year': -1, '_id.month': -1 } }
    ]);

    const totals = await Payment.aggregate([
      { $match: matchStage },
      {
        $group: {
          _id: null,
          totalAmount: { $sum: '$amount' },
          totalCount: { $sum: 1 },
          avgAmount: { $avg: '$amount' },
          maxAmount: { $max: '$amount' },
          minAmount: { $min: '$amount' }
        }
      }
    ]);

    res.status(200).json({
      success: true,
      data: {
        summary,
        totals: totals[0] || { totalAmount: 0, totalCount: 0 }
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  getPayments,
  getPayment,
  createPayment,
  updatePayment,
  deletePayment,
  getPaymentsByEnrollment,
  generateReceipt,
  getPaymentSummary
};