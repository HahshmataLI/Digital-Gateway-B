const mongoose = require('mongoose');

const courseSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide course name'],
    trim: true,
    unique: true,
    maxlength: [100, 'Course name cannot be more than 100 characters']
  },
  code: {
    type: String,
    required: [true, 'Please provide course code'],
    uppercase: true,
    unique: true,
    match: [/^[A-Z]{3}\d{3}$/, 'Course code must be in format: ABC123']
  },
  description: {
    type: String,
    required: [true, 'Please provide course description'],
    maxlength: [1000, 'Description cannot be more than 1000 characters']
  },
  duration: {
    type: String,
    required: [true, 'Please provide course duration'],
    enum: ['1 month', '2 months', '3 months', '6 months', '1 year']
  },
  fees: {
    type: Number,
    required: [true, 'Please provide course fees'],
    min: [0, 'Fees cannot be negative']
  },
  curriculum: [{
    topic: {
      type: String,
      required: [true, 'Please provide topic name']
    },
    hours: {
      type: Number,
      required: [true, 'Please provide topic hours'],
      min: [1, 'Hours must be at least 1']
    }
  }],
  prerequisites: [String],
  isActive: {
    type: Boolean,
    default: true
  },
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Index for better search performance
courseSchema.index({ name: 'text', description: 'text', code: 1 });

const Course = mongoose.model('Course', courseSchema);

module.exports = Course;