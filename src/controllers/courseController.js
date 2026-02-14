const Course = require('../models/Course');

// @desc    Get all courses
// @route   GET /api/courses
// @access  Public (for website) & Private
const getCourses = async (req, res) => {
  try {
    const { search, isActive, duration, page = 1, limit = 10 } = req.query;
    
    // Build query
    const query = {};
    
    // Search in name, description, code
    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
        { code: { $regex: search, $options: 'i' } }
      ];
    }
    
    // Filter by active status
    if (isActive !== undefined && isActive !== '') {
      // Handle both string 'true'/'false' and boolean
      query.isActive = isActive === 'true' || isActive === true;
    }
    
    // Filter by duration
    if (duration && duration !== '') {
      query.duration = duration;
    }
    
    // Pagination
    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;
    
    // Execute query with pagination
    const courses = await Course.find(query)
      .populate('createdBy', 'name')
      .sort('-createdAt')
      .skip(skip)
      .limit(limitNum);
    
    const total = await Course.countDocuments(query);
    
    res.status(200).json({
      success: true,
      count: courses.length,
      total,
      totalPages: Math.ceil(total / limitNum),
      currentPage: pageNum,
      data: courses
    });
    
  } catch (error) {
    console.error('Error in getCourses:', error);
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get single course
// @route   GET /api/courses/:id
// @access  Public (for website) & Private
const getCourse = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id)
      .populate('createdBy', 'name email')
      .populate('updatedBy', 'name email');
    
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }
    
    res.status(200).json({
      success: true,
      data: course
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Create new course
// @route   POST /api/courses
// @access  Private (Admin, Counselor)
const createCourse = async (req, res) => {
  try {
    // Add createdBy if user is authenticated
    const courseData = {
      ...req.body,
      ...(req.user && { createdBy: req.user._id })
    };
    
    const course = await Course.create(courseData);
    
    res.status(201).json({
      success: true,
      message: 'Course created successfully',
      data: course
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update course
// @route   PUT /api/courses/:id
// @access  Private (Admin, Counselor)
const updateCourse = async (req, res) => {
  try {
    let course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }
    
    // Update course
    const updateData = {
      ...req.body,
      updatedBy: req.user?._id
    };
    
    course = await Course.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    
    res.status(200).json({
      success: true,
      message: 'Course updated successfully',
      data: course
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Delete course (soft delete - set inactive)
// @route   DELETE /api/courses/:id
// @access  Private/Admin only
const deleteCourse = async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    
    if (!course) {
      return res.status(404).json({
        success: false,
        message: 'Course not found'
      });
    }
    
    // Soft delete - set isActive to false
    course.isActive = false;
    course.updatedBy = req.user._id;
    await course.save();
    
    res.status(200).json({
      success: true,
      message: 'Course deactivated successfully'
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get active courses (for website/public)
// @route   GET /api/courses/active
// @access  Public
const getActiveCourses = async (req, res) => {
  try {
    const courses = await Course.find({ isActive: true })
      .select('name code description duration fees')
      .sort('name');
    
    res.status(200).json({
      success: true,
      count: courses.length,
      data: courses
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  getCourses,
  getCourse,
  createCourse,
  updateCourse,
  deleteCourse,
  getActiveCourses
};