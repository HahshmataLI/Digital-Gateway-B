const Attendance = require('../models/Attendance');
const Enrollment = require('../models/Enrollment');
const Batch = require('../models/Batch');

// @desc    Mark attendance for batch
// @route   POST /api/attendance/batch/:batchId
// @access  Private (Admin, Trainer)
const markBatchAttendance = async (req, res) => {
  try {
    const { batchId } = req.params;
    const { attendance } = req.body;
    const date = new Date();
    date.setHours(0, 0, 0, 0);

    // Check if batch exists
    const batch = await Batch.findById(batchId);
    if (!batch) {
      return res.status(404).json({
        success: false,
        message: 'Batch not found'
      });
    }

    const operations = attendance.map((record) => ({
      updateOne: {
        filter: {
          batch: batchId,
          enrollment: record.enrollment,
          date: date
        },
        update: {
          $set: {
            batch: batchId,
            enrollment: record.enrollment,
            date: date,
            status: record.status,
            markedBy: req.user._id,
            remarks: record.remarks || ''
          }
        },
        upsert: true
      }
    }));

    await Attendance.bulkWrite(operations);

    res.status(200).json({
      success: true,
      message: 'Attendance marked successfully'
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get attendance by batch and date
// @route   GET /api/attendance/batch/:batchId
// @access  Private (Admin, Trainer, Counselor)
const getBatchAttendance = async (req, res) => {
  try {
    const { batchId } = req.params;
    const { date } = req.query;
    
    const queryDate = date ? new Date(date) : new Date();
    queryDate.setHours(0, 0, 0, 0);
    const nextDate = new Date(queryDate);
    nextDate.setDate(nextDate.getDate() + 1);

    // Get all enrolled students
    const enrollments = await Enrollment.find({
      batch: batchId,
      enrollmentStatus: { $in: ['confirmed', 'ongoing'] },
      isActive: true
    }).populate('student', 'name email phone');

    // Get attendance for the date
    const attendanceRecords = await Attendance.find({
      batch: batchId,
      date: {
        $gte: queryDate,
        $lt: nextDate
      }
    });

    // Create map of attendance records
    const attendanceMap = {};
    attendanceRecords.forEach(record => {
      attendanceMap[record.enrollment.toString()] = record;
    });

    // Combine data
    const data = enrollments.map(enrollment => ({
      enrollment: {
        _id: enrollment._id,
        enrollmentNumber: enrollment.enrollmentNumber,
        student: enrollment.student
      },
      attendance: attendanceMap[enrollment._id.toString()] || null
    }));

    const summary = {
      date: queryDate,
      batch: batchId,
      total: enrollments.length,
      present: attendanceRecords.filter(r => r.status === 'present').length,
      absent: attendanceRecords.filter(r => r.status === 'absent').length,
      late: attendanceRecords.filter(r => r.status === 'late').length,
      leave: attendanceRecords.filter(r => r.status === 'leave').length,
      percentage: enrollments.length > 0 
        ? ((attendanceRecords.filter(r => r.status === 'present' || r.status === 'late').length / enrollments.length) * 100).toFixed(2)
        : 0
    };

    res.status(200).json({
      success: true,
      data,
      summary
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get attendance report
// @route   GET /api/attendance/report/:batchId
// @access  Private (Admin, Trainer)
const getAttendanceReport = async (req, res) => {
  try {
    const { batchId } = req.params;
    const { startDate, endDate } = req.query;

    const start = new Date(startDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(endDate);
    end.setHours(23, 59, 59, 999);

    const attendance = await Attendance.aggregate([
      {
        $match: {
          batch: mongoose.Types.ObjectId(batchId),
          date: { $gte: start, $lte: end }
        }
      },
      {
        $group: {
          _id: {
            date: { $dateToString: { format: '%Y-%m-%d', date: '$date' } },
            status: '$status'
          },
          count: { $sum: 1 }
        }
      },
      {
        $group: {
          _id: '$_id.date',
          statuses: {
            $push: {
              status: '$_id.status',
              count: '$count'
            }
          },
          total: { $sum: '$count' }
        }
      },
      { $sort: { _id: 1 } }
    ]);

    res.status(200).json({
      success: true,
      data: attendance
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  markBatchAttendance,
  getBatchAttendance,
  getAttendanceReport
};