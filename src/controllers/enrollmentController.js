const Enrollment = require('../models/Enrollment');
const Lead = require('../models/Lead');
const Batch = require('../models/Batch');

// @desc    Get all enrollments
// @route   GET /api/enrollments
// @access  Private (Admin, Counselor, Accountant)
const getEnrollments = async (req, res) => {
  try {
    const { 
      status, 
      paymentStatus, 
      course, 
      batch, 
      startDate, 
      endDate,
      page = 1,
      limit = 10,
      search 
    } = req.query;

    const query = { isActive: true };

    // Filters
    if (status) query.enrollmentStatus = status;
    if (paymentStatus) query['fees.paymentStatus'] = paymentStatus;
    if (course) query.course = course;
    if (batch) query.batch = batch;
    
    // Date range filter
    if (startDate || endDate) {
      query.enrollmentDate = {};
      if (startDate) query.enrollmentDate.$gte = new Date(startDate);
      if (endDate) query.enrollmentDate.$lte = new Date(endDate);
    }

    // Search by student name, email, phone, enrollment number
    if (search) {
      query.$or = [
        { 'student.name': { $regex: search, $options: 'i' } },
        { 'student.email': { $regex: search, $options: 'i' } },
        { 'student.phone': { $regex: search, $options: 'i' } },
        { enrollmentNumber: { $regex: search, $options: 'i' } }
      ];
    }

    // Role-based access
    if (req.user.role === 'counselor') {
      query.enrolledBy = req.user._id;
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const enrollments = await Enrollment.find(query)
      .populate('course', 'name code fees')
      .populate('batch', 'name batchNumber')
      .populate('enrolledBy', 'name email')
      .populate('lead', 'name email source')
      .sort('-enrollmentDate')
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Enrollment.countDocuments(query);

    res.status(200).json({
      success: true,
      count: enrollments.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      data: enrollments
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get single enrollment
// @route   GET /api/enrollments/:id
// @access  Private
const getEnrollment = async (req, res) => {
  try {
    const enrollment = await Enrollment.findById(req.params.id)
      .populate('course', 'name code duration fees')
      .populate('batch', 'name batchNumber startDate endDate schedule')
      .populate('enrolledBy', 'name email')
      .populate('lead', 'name email phone source')
      .populate({
        path: 'batch',
        populate: {
          path: 'trainer',
          select: 'name email phone'
        }
      });

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    res.status(200).json({
      success: true,
      data: enrollment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Create enrollment from lead
// @route   POST /api/enrollments
// @access  Private (Admin, Counselor)
const createEnrollment = async (req, res) => {
  try {
    const enrollmentData = {
      ...req.body,
      enrolledBy: req.user._id
    };

    // Calculate final amount
    enrollmentData.fees.finalAmount = 
      enrollmentData.fees.total - enrollmentData.fees.discount;

    const enrollment = await Enrollment.create(enrollmentData);

    // Update lead status to 'converted' if lead exists
    if (enrollmentData.lead) {
      await Lead.findByIdAndUpdate(
        enrollmentData.lead,
        { 
          status: 'converted',
          updatedBy: req.user._id
        }
      );
    }

    // Update batch enrolled count if batch is assigned
    if (enrollmentData.batch) {
      await Batch.findByIdAndUpdate(
        enrollmentData.batch,
        { 
          $inc: { 'capacity.enrolled': 1 },
          $push: { enrolledStudents: enrollment._id }
        }
      );
    }

    const populatedEnrollment = await Enrollment.findById(enrollment._id)
      .populate('course', 'name code')
      .populate('batch', 'name batchNumber')
      .populate('enrolledBy', 'name email');

    res.status(201).json({
      success: true,
      message: 'Enrollment created successfully',
      data: populatedEnrollment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update enrollment
// @route   PUT /api/enrollments/:id
// @access  Private (Admin, Counselor)
const updateEnrollment = async (req, res) => {
  try {
    let enrollment = await Enrollment.findById(req.params.id);

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Check permission
    if (req.user.role === 'counselor' && 
        enrollment.enrolledBy.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this enrollment'
      });
    }

    const updateData = {
      ...req.body,
      updatedBy: req.user._id
    };

    // Recalculate final amount if fees changed
    if (req.body.fees) {
      updateData.fees.finalAmount = 
        req.body.fees.total - req.body.fees.discount;
      updateData.fees.dueAmount = 
        updateData.fees.finalAmount - (req.body.fees.paidAmount || enrollment.fees.paidAmount);
    }

    enrollment = await Enrollment.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).populate('course', 'name code')
     .populate('batch', 'name batchNumber')
     .populate('enrolledBy', 'name email');

    res.status(200).json({
      success: true,
      message: 'Enrollment updated successfully',
      data: enrollment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Delete enrollment (soft delete)
// @route   DELETE /api/enrollments/:id
// @access  Private/Admin only
const deleteEnrollment = async (req, res) => {
  try {
    const enrollment = await Enrollment.findById(req.params.id);

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Soft delete
    enrollment.isActive = false;
    await enrollment.save();

    // Update batch enrolled count
    if (enrollment.batch) {
      await Batch.findByIdAndUpdate(
        enrollment.batch,
        { 
          $inc: { 'capacity.enrolled': -1 },
          $pull: { enrolledStudents: enrollment._id }
        }
      );
    }

    res.status(200).json({
      success: true,
      message: 'Enrollment deleted successfully'
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update enrollment status
// @route   PATCH /api/enrollments/:id/status
// @access  Private
const updateEnrollmentStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const enrollment = await Enrollment.findByIdAndUpdate(
      req.params.id,
      { 
        enrollmentStatus: status,
        updatedBy: req.user._id
      },
      { new: true, runValidators: true }
    );

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Enrollment status updated successfully',
      data: enrollment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};
// @desc    Get enrollment statistics
// @route   GET /api/enrollments/stats
// @access  Private (Admin, Counselor, Accountant)
const getEnrollmentStats = async (req, res) => {
  try {
    const stats = await Enrollment.aggregate([
      { $match: { isActive: true } },
      {
        $group: {
          _id: null,
          total: { $sum: 1 },
          confirmed: {
            $sum: {
              $cond: [{ $eq: ['$enrollmentStatus', 'confirmed'] }, 1, 0]
            }
          },
          pendingPayment: {
            $sum: {
              $cond: [{ $eq: ['$fees.paymentStatus', 'pending'] }, 1, 0]
            }
          },
          revenue: { $sum: '$fees.paidAmount' }
        }
      }
    ]);

    res.status(200).json({
      success: true,
      data: stats[0] || {
        total: 0,
        confirmed: 0,
        pendingPayment: 0,
        revenue: 0
      }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get enrollment by lead
// @route   GET /api/enrollments/lead/:leadId
// @access  Private
const getEnrollmentByLead = async (req, res) => {
  try {
    const enrollment = await Enrollment.findOne({ 
      lead: req.params.leadId,
      isActive: true 
    }).populate('course', 'name code')
      .populate('batch', 'name batchNumber');

    res.status(200).json({
      success: true,
      data: enrollment
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  getEnrollments,
  getEnrollment,
  getEnrollmentStats,
  createEnrollment,
  updateEnrollment,
  deleteEnrollment,
  updateEnrollmentStatus,
  getEnrollmentByLead
};