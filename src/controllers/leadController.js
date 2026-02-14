const Lead = require('../models/Lead');

// @desc    Get all leads
// @route   GET /api/leads
// @access  Private (Admin, Counselor)
const getLeads = async (req, res) => {
  try {
    const { status, source, assignedTo, startDate, endDate } = req.query;
    
    // Build query
    const query = {};
    
    if (status) query.status = status;
    if (source) query.source = source;
    if (assignedTo) query.assignedTo = assignedTo;
    
    // Date range filter
    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = new Date(startDate);
      if (endDate) query.createdAt.$lte = new Date(endDate);
    }
    
    // If user is counselor, show only assigned leads
    if (req.user.role === 'counselor') {
      query.$or = [
        { assignedTo: req.user._id },
        { assignedTo: null }
      ];
    }
    
    // Execute query with pagination
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;
    
    const leads = await Lead.find(query)
      .populate('assignedTo', 'name email')
      .populate('courseInterested', 'name')
      .sort('-createdAt')
      .skip(skip)
      .limit(limit);
    
    const total = await Lead.countDocuments(query);
    
    res.status(200).json({
      success: true,
      count: leads.length,
      total,
      totalPages: Math.ceil(total / limit),
      currentPage: page,
      data: leads
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get single lead
// @route   GET /api/leads/:id
// @access  Private (Admin, Counselor)
const getLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate('assignedTo', 'name email phone')
      .populate('courseInterested', 'name fees')
      .populate('followUps.createdBy', 'name');
    
    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found'
      });
    }
    
    // Check permission (counselors can only view assigned leads)
    if (req.user.role === 'counselor' && 
        lead.assignedTo && 
        lead.assignedTo._id.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to access this lead'
      });
    }
    
    res.status(200).json({
      success: true,
      data: lead
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Create new lead
// @route   POST /api/leads
// @access  Private (Admin, Counselor) & Public (for website form)
const createLead = async (req, res) => {
  try {
   const leadData = {
  ...req.body
};
    
    // If created from website (no auth), set default values
    if (!req.user) {
      leadData.source = 'website';
      leadData.status = 'new';
    }
    
    const lead = await Lead.create(leadData);
    
    res.status(201).json({
      success: true,
      message: 'Lead created successfully',
      data: lead
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Update lead
// @route   PUT /api/leads/:id
// @access  Private (Admin, Counselor)
const updateLead = async (req, res) => {
  try {
    let lead = await Lead.findById(req.params.id);
    
    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found'
      });
    }
    
    // Check permission
    if (req.user.role === 'counselor' && 
        lead.assignedTo && 
        lead.assignedTo.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to update this lead'
      });
    }
    
    // Prepare update data
    const updateData = {
      ...req.body,
      updatedBy: req.user._id 
    };
    
    // Auto-assign to current user if not assigned (optional feature)
    // if (!lead.assignedTo && req.body.status === 'contacted') {
    //   updateData.assignedTo = req.user._id;
    // }
    
    // Update lead
    lead = await Lead.findByIdAndUpdate(
      req.params.id,
      updateData,
      { new: true, runValidators: true }
    );
    
    // Populate the response
    const populatedLead = await Lead.findById(lead._id)
      .populate('assignedTo', 'name email phone')
      .populate('courseInterested', 'name fees');
    
    res.status(200).json({
      success: true,
      message: 'Lead updated successfully',
      data: populatedLead
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Add follow-up to lead
// @route   POST /api/leads/:id/follow-up
// @access  Private (Admin, Counselor)
const addFollowUp = async (req, res) => {
  try {
    const { note, nextFollowUpDate } = req.body;
    
    if (!note) {
      return res.status(400).json({
        success: false,
        message: 'Please provide follow-up note'
      });
    }
    
    const lead = await Lead.findById(req.params.id);
    
    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found'
      });
    }
    
    // Check permission
    if (req.user.role === 'counselor' && 
        lead.assignedTo && 
        lead.assignedTo.toString() !== req.user._id.toString()) {
      return res.status(403).json({
        success: false,
        message: 'Not authorized to add follow-up to this lead'
      });
    }
    
    // Create follow-up object
    const followUp = {
      note,
      nextFollowUpDate: nextFollowUpDate ? new Date(nextFollowUpDate) : null,
      createdBy: req.user._id
    };
    
    // Add follow-up and update lead status
    lead.followUps.push(followUp);
    lead.lastFollowUpDate = new Date();
    lead.nextFollowUpDate = nextFollowUpDate ? new Date(nextFollowUpDate) : null;
    lead.status = 'follow-up';
    lead.updatedBy = req.user._id;
    
    await lead.save();
    
    res.status(200).json({
      success: true,
      message: 'Follow-up added successfully',
      data: lead
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Delete lead
// @route   DELETE /api/leads/:id
// @access  Private/Admin only
const deleteLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    
    if (!lead) {
      return res.status(404).json({
        success: false,
        message: 'Lead not found'
      });
    }
    
    await lead.deleteOne();
    
    res.status(200).json({
      success: true,
      message: 'Lead deleted successfully'
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Get leads by source
// @route   GET /api/leads/source/:source
// @access  Private (Admin, Counselor)
const getLeadsBySource = async (req, res) => {
  try {
    const leads = await Lead.find({ source: req.params.source })
      .sort('-createdAt')
      .limit(50);
    
    res.status(200).json({
      success: true,
      count: leads.length,
      data: leads
    });
    
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    });
  }
};

module.exports = {
  getLeads,
  getLead,
  createLead,
  updateLead,
  addFollowUp,
  deleteLead,
  getLeadsBySource
};