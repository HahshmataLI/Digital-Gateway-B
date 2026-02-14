const mongoose = require('mongoose');

const leadSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please provide lead name'],
    trim: true,
    maxlength: [100, 'Name cannot be more than 100 characters']
  },
  email: {
    type: String,
    required: [true, 'Please provide email'],
    lowercase: true,
    match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email']
  },
  phone: {
    type: String,
    required: [true, 'Please provide phone number'],
    match: [/^03[0-9]{9}$/, 'Please provide a valid 10-digit phone number']
  },
  source: {
    type: String,
    enum: ['website', 'whatsapp', 'walk-in', 'referral'],
    default: 'website'
  },
  status: {
    type: String,
    enum: ['new', 'contacted', 'follow-up', 'converted', 'closed'],
    default: 'new'
  },
  courseInterested: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course'
  },
  assignedTo: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  },
  notes: {
    type: String,
    maxlength: [1000, 'Notes cannot be more than 1000 characters']
  },
  followUps: [{
    date: {
      type: Date,
      default: Date.now
    },
    note: {
      type: String,
      required: [true, 'Please provide follow-up note']
    },
    nextFollowUpDate: Date,
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User'
    }
  }],
  lastFollowUpDate: Date,
  nextFollowUpDate: Date,
 createdBy: {
  type: mongoose.Schema.Types.ObjectId,
  ref: 'User',
  default: null
}
,
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }
}, {
  timestamps: true
});

// Index for better query performance
leadSchema.index({ status: 1 });
leadSchema.index({ assignedTo: 1 });
leadSchema.index({ source: 1 });
leadSchema.index({ createdAt: -1 });

const Lead = mongoose.model('Lead', leadSchema);

module.exports = Lead;