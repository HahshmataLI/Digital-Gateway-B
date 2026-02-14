const mongoose = require('mongoose');

const batchSchema = new mongoose.Schema({
  batchNumber: {
    type: String,
    unique: true,
    trim: true
  },
  name: {
    type: String,
    required: [true, 'Batch name is required'],
    trim: true
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: [true, 'Course is required']
  },
  trainer: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: [true, 'Trainer is required']
  },
  startDate: {
    type: Date,
    required: [true, 'Start date is required']
  },
  endDate: {
    type: Date,
    required: [true, 'End date is required']
  },
  schedule: {
    days: [{
      type: String,
      enum: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
    }],
    startTime: {
      type: String,
      required: true,
      match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Please provide valid time format (HH:MM)']
    },
    endTime: {
      type: String,
      required: true,
      match: [/^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/, 'Please provide valid time format (HH:MM)']
    },
    format: {
      type: String,
      enum: ['online', 'offline', 'hybrid'],
      default: 'offline'
    }
  },
  capacity: {
    max: {
      type: Number,
      required: [true, 'Maximum capacity is required'],
      min: 1
    },
    enrolled: {
      type: Number,
      default: 0,
      min: 0
    },
    available: {
      type: Number,
      default: 0
    }
  },
  status: {
    type: String,
    enum: ['upcoming', 'ongoing', 'completed', 'cancelled'],
    default: 'upcoming'
  },
  room: {
    type: String,
    trim: true
  },
  meetingLink: {
    type: String,
    trim: true
  },
  materials: [{
    title: String,
    url: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  enrolledStudents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Enrollment'
  }],
  createdBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Generate batch number before saving
batchSchema.pre('save', async function () {

  // 1️⃣ Generate batch number
  if (this.isNew && !this.batchNumber) {
    const year = new Date().getFullYear();
    const count = await mongoose.model('Batch').countDocuments();
    this.batchNumber = `BATCH-${year}-${String(count + 1).padStart(3, '0')}`;
  }

  // 2️⃣ Validate dates
  if (this.endDate < this.startDate) {
    throw new Error('End date cannot be before start date');
  }

  // 3️⃣ Calculate available seats
  this.capacity.available = this.capacity.max - this.capacity.enrolled;

  // 4️⃣ Auto-update status
  const today = new Date();

  if (this.startDate > today) {
    this.status = 'upcoming';
  } else if (this.startDate <= today && this.endDate >= today) {
    this.status = 'ongoing';
  } else {
    this.status = 'completed';
  }
});


const Batch = mongoose.model('Batch', batchSchema);
module.exports = Batch;