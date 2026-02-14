const mongoose = require('mongoose');

const paymentSchema = new mongoose.Schema({
    paymentNumber: {
      type: String,
      unique: true,
      trim: true
    },

  enrollment: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Enrollment',
    required: [true, 'Enrollment is required']
  },
  amount: {
    type: Number,
    required: [true, 'Payment amount is required'],
    min: [1, 'Amount must be greater than 0']
  },
  paymentDate: {
    type: Date,
    default: Date.now
  },
  paymentMode: {
    type: String,
    enum: ['cash', 'card', 'upi', 'bank_transfer', 'cheque'],
    required: [true, 'Payment mode is required']
  },
  transactionDetails: {
    reference: String,
    bankName: String,
    cardLastFour: String,
    upiId: String,
    chequeNumber: String,
    chequeDate: Date
  },
  status: {
    type: String,
    enum: ['success', 'pending', 'failed', 'refunded'],
    default: 'success'
  },
  remarks: {
    type: String,
    maxlength: 200
  },
  receivedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  receiptNumber: {
    type: String,
    unique: true,
    sparse: true
  },
  isActive: {
    type: Boolean,
    default: true
  }
}, {
  timestamps: true
});

// Generate payment number before saving
paymentSchema.pre('save', async function () {
  if (this.isNew && !this.paymentNumber) {
    const year = new Date().getFullYear();
    const count = await mongoose.model('Payment').countDocuments();

    this.paymentNumber = `PAY-${year}-${String(count + 1).padStart(4, '0')}`;

    if (this.status === 'success') {
      this.receiptNumber = `RCPT-${year}-${String(count + 1).padStart(4, '0')}`;
    }
  }
});


// Update enrollment payment status after payment
paymentSchema.post('save', async function(doc) {
  if (doc.status === 'success') {
    const Enrollment = mongoose.model('Enrollment');
    const enrollment = await Enrollment.findById(doc.enrollment);
    
    if (enrollment) {
      enrollment.fees.paidAmount += doc.amount;
      enrollment.fees.dueAmount = enrollment.fees.finalAmount - enrollment.fees.paidAmount;
      
      if (enrollment.fees.paidAmount >= enrollment.fees.finalAmount) {
        enrollment.fees.paymentStatus = 'completed';
        enrollment.enrollmentStatus = 'confirmed';
      } else if (enrollment.fees.paidAmount > 0) {
        enrollment.fees.paymentStatus = 'partial';
      }
      
      await enrollment.save();
    }
  }
});

const Payment = mongoose.model('Payment', paymentSchema);
module.exports = Payment;