const mongoose = require('mongoose');

const enrollmentSchema = new mongoose.Schema({
  enrollmentNumber: {
  type: String,
  unique: true,
  trim: true
},

  student: {
    name: {
      type: String,
      required: [true, 'Student name is required'],
      trim: true
    },
    email: {
      type: String,
      required: [true, 'Student email is required'],
      lowercase: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
    },
    phone: {
      type: String,
      required: [true, 'Student phone is required'],
      match: [/^[0-9]{10,12}$/, 'Please provide a valid phone number']
    },
    address: {
      type: String,
      required: [true, 'Student address is required']
    },
    qualification: {
      type: String,
      required: [true, 'Student qualification is required']
    },
    occupation: {
      type: String,
      default: ''
    }
  },
  lead: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Lead'
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: [true, 'Course is required']
  },
  batch: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Batch'
  },
  enrollmentDate: {
    type: Date,
    default: Date.now
  },
  enrollmentStatus: {
    type: String,
    enum: ['pending', 'confirmed', 'cancelled', 'completed'],
    default: 'pending'
  },
  fees: {
    total: {
      type: Number,
      required: [true, 'Total fees is required'],
      min: 0
    },
    discount: {
      type: Number,
      default: 0,
      min: 0
    },
    finalAmount: {
      type: Number,
      required: true,
      min: 0
    },
    paidAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    dueAmount: {
      type: Number,
      default: 0,
      min: 0
    },
    paymentStatus: {
      type: String,
      enum: ['pending', 'partial', 'completed'],
      default: 'pending'
    }
  },
  documents: [{
    type: {
      type: String,
      enum: ['id_proof', 'qualification', 'photo', 'other']
    },
    url: String,
    uploadedAt: {
      type: Date,
      default: Date.now
    }
  }],
  enrolledBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  notes: {
    type: String,
    maxlength: 500
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

enrollmentSchema.pre('save', async function () {
  if (this.isNew && !this.enrollmentNumber) {
    const year = new Date().getFullYear();
    const count = await mongoose.model('Enrollment').countDocuments();
    this.enrollmentNumber = `ENR-${year}-${String(count + 1).padStart(4, '0')}`;
  }

  this.fees.dueAmount = this.fees.finalAmount - this.fees.paidAmount;
});


// Update due amount before saving
// enrollmentSchema.pre('save', function(next) {
//   this.fees.dueAmount = this.fees.finalAmount - this.fees.paidAmount;
//   next();
// });

const Enrollment = mongoose.model('Enrollment', enrollmentSchema);
module.exports = Enrollment;