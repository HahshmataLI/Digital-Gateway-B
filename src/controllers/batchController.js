const Batch = require('../models/Batch');
const Course = require('../models/Course');
const Enrollment = require('../models/Enrollment');

// @desc    Get all batches
// @route   GET /api/batches
// @access  Private (Admin, Counselor, Trainer)
const getBatches = async (req, res) => {
  try {
    const { 
      course, 
      trainer, 
      status, 
      startDate, 
      endDate,
      search,
      page = 1,
      limit = 10
    } = req.query;

    const query = { isActive: true };

    // Filters
    if (course) query.course = course;
    if (trainer) query.trainer = trainer;
    if (status) query.status = status;
    
    // Date range filter
    if (startDate || endDate) {
      query.startDate = {};
      if (startDate) query.startDate.$gte = new Date(startDate);
      if (endDate) query.startDate.$lte = new Date(endDate);
    }

    // Search by batch name or number
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { batchNumber: { $regex: search, $options: 'i' } }
      ];
    }

    // Role-based access
    if (req.user.role === 'trainer') {
      query.trainer = req.user._id;
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const batches = await Batch.find(query)
      .populate('course', 'name code duration')
      .populate('trainer', 'name email phone')
      .populate('createdBy', 'name email')
      .sort('-createdAt')
      .skip(skip)
      .limit(parseInt(limit));

    const total = await Batch.countDocuments(query);

    // Get enrolled students count for each batch
    const batchIds = batches.map(b => b._id);
    const enrollments = await Enrollment.aggregate([
      { $match: { batch: { $in: batchIds }, isActive: true } },
      { $group: { _id: '$batch', count: { $sum: 1 } } }
    ]);

    // Add enrolled count to each batch
    batches.forEach(batch => {
      const enrollment = enrollments.find(e => e._id.equals(batch._id));
      batch.capacity.enrolled = enrollment?.count || 0;
      batch.capacity.available = batch.capacity.max - batch.capacity.enrolled;
    });

    res.status(200).json({
      success: true,
      count: batches.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: parseInt(page),
      data: batches
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get single batch
// @route   GET /api/batches/:id
// @access  Private
const getBatch = async (req, res) => {
  try {
    const batch = await Batch.findById(req.params.id)
      .populate('course', 'name code duration fees curriculum')
      .populate('trainer', 'name email phone')
      .populate('createdBy', 'name email')
      .populate({
        path: 'enrolledStudents',
        populate: {
          path: 'student',
          select: 'name email phone'
        }
      });

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    // Get actual enrolled count from enrollments
    const enrolledCount = await Enrollment.countDocuments({
      batch: batch._id,
      isActive: true,
      enrollmentStatus: { $in: ['confirmed', 'pending'] }
    });

    batch.capacity.enrolled = enrolledCount;
    batch.capacity.available = batch.capacity.max - enrolledCount;

    res.status(200).json({
      success: true,
      data: batch
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Create new batch
// @route   POST /api/batches
// @access  Private (Admin, Counselor)
const createBatch = async (req, res) => {
  try {
    // Check if course exists
    const course = await Course.findById(req.body.course);
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }

    // Calculate end date based on course duration if not provided
    if (!req.body.endDate && req.body.startDate) {
      const startDate = new Date(req.body.startDate);
      const durationMap = {
        '1 month': 30,
        '2 months': 60,
        '3 months': 90,
        '6 months': 180,
        '1 year': 365
      };
      const days = durationMap[course.duration] || 90;
      req.body.endDate = new Date(startDate.setDate(startDate.getDate() + days));
    }

    const batchData = {
      ...req.body,
      createdBy: req.user._id,
      'capacity.available': req.body.capacity.max
    };

    const batch = await Batch.create(batchData);

    const populatedBatch = await Batch.findById(batch._id)
      .populate('course', 'name code')
      .populate('trainer', 'name email');

    res.status(201).json({
      success: true,
      message: 'Batch created successfully',
      data: populatedBatch
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update batch
// @route   PUT /api/batches/:id
// @access  Private (Admin, Counselor)
const updateBatch = async (req, res) => {
  try {
    let batch = await Batch.findById(req.params.id);

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    // Don't allow updating if batch is completed or cancelled
    if (batch.status === 'completed' || batch.status === 'cancelled') {
      return res.status(400).json({
        success: false,
        message: `Cannot update ${batch.status} batch`
      });
    }

    const updateData = {
      ...req.body,
      updatedBy: req.user._id
    };

    // Recalculate available seats if max capacity changed
    if (req.body.capacity?.max) {
      const enrolledCount = await Enrollment.countDocuments({
        batch: batch._id,
        isActive: true
      });
      updateData.capacity.available = req.body.capacity.max - enrolledCount;
    }

    batch = await Batch.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    ).populate('course', 'name code')
     .populate('trainer', 'name email');

    res.status(200).json({
      success: true,
      message: 'Batch updated successfully',
      data: batch
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Delete batch (soft delete)
// @route   DELETE /api/batches/:id
// @access  Private/Admin only
const deleteBatch = async (req, res) => {
  try {
    const batch = await Batch.findById(req.params.id);

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    // Check if batch has enrolled students
    const enrolledCount = await Enrollment.countDocuments({
      batch: batch._id,
      isActive: true
    });

    if (enrolledCount > 0) {
      return res.status(400).json({
        success: false,
        message: 'Cannot delete batch with enrolled students'
      });
    }

    // Soft delete
    batch.isActive = false;
    await batch.save();

    res.status(200).json({
      success: true,
      message: 'Batch deleted successfully'
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update batch status
// @route   PATCH /api/batches/:id/status
// @access  Private (Admin, Counselor, Trainer)
const updateBatchStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const batch = await Batch.findByIdAndUpdate(
      req.params.id,
      { 
        status,
        updatedBy: req.user._id
      },
      { new: true, runValidators: true }
    );

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    res.status(200).json({
      success: true,
      message: 'Batch status updated successfully',
      data: batch
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get batches by course
// @route   GET /api/batches/course/:courseId
// @access  Private
const getBatchesByCourse = async (req, res) => {
  try {
    const batches = await Batch.find({
      course: req.params.courseId,
      isActive: true,
      status: { $in: ['upcoming', 'ongoing'] }
    })
      .select('name batchNumber startDate endDate schedule capacity')
      .sort('startDate');

    // Get enrolled counts for each batch
    const batchIds = batches.map(b => b._id);
    const enrollments = await Enrollment.aggregate([
      { $match: { batch: { $in: batchIds }, isActive: true } },
      { $group: { _id: '$batch', count: { $sum: 1 } } }
    ]);

    batches.forEach(batch => {
      const enrollment = enrollments.find(e => e._id.equals(batch._id));
      batch.capacity.enrolled = enrollment?.count || 0;
      batch.capacity.available = batch.capacity.max - batch.capacity.enrolled;
    });

    res.status(200).json({
      success: true,
      count: batches.length,
      data: batches
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Enroll student in batch
// @route   POST /api/batches/:id/enroll
// @access  Private (Admin, Counselor)
const enrollStudentInBatch = async (req, res) => {
  try {
    const { enrollmentId } = req.body;
    const batch = await Batch.findById(req.params.id);

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    // Check if batch has available seats
    const enrolledCount = await Enrollment.countDocuments({
      batch: batch._id,
      isActive: true
    });

    if (enrolledCount >= batch.capacity.max) {
      return res.status(400).json({
        success: false,
        message: 'Batch is full'
      });
    }

    // Update enrollment with batch
    const enrollment = await Enrollment.findByIdAndUpdate(
      enrollmentId,
      { 
        batch: batch._id,
        updatedBy: req.user._id
      },
      { new: true }
    );

    if (!enrollment) {
      return res.status(404).json({
        success: false,
        message: 'Enrollment not found'
      });
    }

    // Add student to batch's enrolled list
    batch.enrolledStudents.push(enrollment._id);
    batch.capacity.enrolled = enrolledCount + 1;
    batch.capacity.available = batch.capacity.max - batch.capacity.enrolled;
    await batch.save();

    res.status(200).json({
      success: true,
      message: 'Student enrolled in batch successfully',
      data: { batch, enrollment }
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get batch attendance
// @route   GET /api/batches/:id/attendance
// @access  Private (Admin, Counselor, Trainer)
const getBatchAttendance = async (req, res) => {
  try {
    const { date } = req.query;
    const batch = await Batch.findById(req.params.id);

    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    // Get enrolled students
    const enrollments = await Enrollment.find({
      batch: batch._id,
      isActive: true,
      enrollmentStatus: { $in: ['confirmed', 'ongoing'] }
    }).populate('student', 'name email phone');

    // Get attendance for the date
    const Attendance = require('../models/Attendance');
    const attendanceDate = date ? new Date(date) : new Date();
    attendanceDate.setHours(0, 0, 0, 0);
    
    const attendanceRecords = await Attendance.find({
      batch: batch._id,
      date: {
        $gte: attendanceDate,
        $lt: new Date(attendanceDate.getTime() + 24 * 60 * 60 * 1000)
      }
    });

    // Combine data
    const attendanceData = enrollments.map(enrollment => {
      const record = attendanceRecords.find(r => 
        r.enrollment.toString() === enrollment._id.toString()
      );
      return {
        enrollment,
        attendance: record || { status: 'absent' }
      };
    });

    res.status(200).json({
      success: true,
      date: attendanceDate,
      batch: batch.name,
      total: enrollments.length,
      present: attendanceRecords.filter(r => r.status === 'present').length,
      absent: attendanceRecords.filter(r => r.status === 'absent').length,
      late: attendanceRecords.filter(r => r.status === 'late').length,
      data: attendanceData
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  getBatches,
  getBatch,
  createBatch,
  updateBatch,
  deleteBatch,
  updateBatchStatus,
  getBatchesByCourse,
  enrollStudentInBatch,
  getBatchAttendance
};