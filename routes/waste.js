const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../data/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// Multer storage setup for waste photos & verification receipts
const uploadsDir = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname) || '.jpg';
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'waste-' + uniqueSuffix + ext);
  }
});

const upload = multer({
  storage: storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed!'), false);
    }
  }
});

// Helper to route request to appropriate authority based on category and PIN
function routeAuthority(categoryId, pincode) {
  const allAuthorities = db.getAll('authorities') || [];
  // Prefer approved authorities; fall back to any existing list
  const approved = allAuthorities.filter(a => a.status === 'approved' || a.status === 'active');
  const authorities = approved.length > 0 ? approved : allAuthorities;
  let matchedAuth = null;

  if (categoryId === 'cat-non-agri') {
    matchedAuth = authorities.find(a => (a.category_handled === 'non-agri' || a.category_handled === 'all') && Array.isArray(a.service_areas) && a.service_areas.includes(pincode)) ||
                  authorities.find(a => a.category_handled === 'non-agri' || a.category_handled === 'all') ||
                  authorities[0];
  } else if (categoryId === 'cat-agri') {
    matchedAuth = authorities.find(a => (a.category_handled === 'agri' || a.category_handled === 'all') && Array.isArray(a.service_areas) && a.service_areas.includes(pincode)) ||
                  authorities.find(a => a.category_handled === 'agri' || a.category_handled === 'all') ||
                  authorities[0];
  } else if (categoryId === 'cat-ewaste') {
    matchedAuth = authorities.find(a => (a.category_handled === 'e-waste' || a.category_handled === 'all') && Array.isArray(a.service_areas) && a.service_areas.includes(pincode)) ||
                  authorities.find(a => a.category_handled === 'e-waste' || a.category_handled === 'all') ||
                  authorities[0];
  } else if (categoryId === 'cat-other') {
    matchedAuth = authorities.find(a => (a.category_handled === 'other' || a.category_handled === 'all') && Array.isArray(a.service_areas) && a.service_areas.includes(pincode)) ||
                  authorities.find(a => a.category_handled === 'other' || a.category_handled === 'all') ||
                  authorities.find(a => a.category_handled === 'non-agri') ||
                  authorities[0];
  } else {
    matchedAuth = authorities.find(a => a.category_handled === categoryId || a.category_handled === 'all') || authorities[0];
  }

  return matchedAuth;
}

// GET /api/waste/categories
router.get('/categories', (req, res) => {
  const categories = db.getAll('categories');
  const settings = db.getSettings();
  const enhanced = categories.map(c => ({
    ...c,
    points_per_kg: (settings.reward_rates && settings.reward_rates[c.id]) || c.points_per_kg
  }));
  return res.json({ success: true, categories: enhanced });
});

// POST /api/waste/submit
router.post('/submit', requireAuth, upload.single('waste_photo'), (req, res) => {
  try {
    const {
      category_id,
      waste_type,
      estimated_qty,
      unit = 'kg',
      address,
      city,
      pincode,
      preferred_date,
      description
    } = req.body;

    if (!category_id || !waste_type || !estimated_qty || !address || !city || !pincode || !preferred_date) {
      return res.status(400).json({ success: false, message: 'Please fill in all mandatory waste collection fields.' });
    }

    const qty = parseFloat(estimated_qty);
    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ success: false, message: 'Please enter a valid positive quantity.' });
    }

    const category = db.getById('categories', category_id);
    if (!category) {
      return res.status(400).json({ success: false, message: 'Invalid waste category selected.' });
    }

    // Determine photo URL
    let photo_url = '/assets/sample-generic.jpg';
    if (req.file) {
      photo_url = '/uploads/' + req.file.filename;
    } else if (req.body.photo_fallback) {
      photo_url = req.body.photo_fallback;
    }

    // Auto-Routing: Identify collection authority
    const assignedAuthority = routeAuthority(category_id, pincode.trim());

    // Generate readable Request ID (e.g., REQ-2026-005)
    const existingCount = db.getAll('requests').length + 1;
    const requestId = `REQ-2026-${String(existingCount).padStart(3, '0')}`;

    const newRequest = {
      id: requestId,
      user_id: req.user.id,
      user_name: req.user.full_name,
      user_mobile: req.user.mobile,
      category_id,
      category_name: category.name,
      waste_type: waste_type.trim(),
      estimated_qty: qty,
      unit: unit.trim(),
      address: address.trim(),
      city: city.trim(),
      pincode: pincode.trim(),
      preferred_date,
      photo_url,
      description: (description || '').trim(),
      status: 'Submitted',
      assigned_authority_id: assignedAuthority ? assignedAuthority.id : null,
      authority_name: assignedAuthority ? assignedAuthority.name : 'Central Municipal Dispatch',
      scheduled_date: null,
      verified_qty: null,
      verified_points: 0,
      verification_notes: null,
      verification_photo: null,
      rejected_reason: null,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };

    db.insert('requests', newRequest);

    // Notify user
    db.addNotification(
      req.user.id,
      'Waste Request Submitted',
      `Your request ${requestId} for ${qty} ${unit} of ${waste_type} has been routed to ${newRequest.authority_name}.`,
      'request',
      requestId
    );

    // If an authority account is linked to this authority, notify them as well
    if (assignedAuthority && assignedAuthority.user_id) {
      db.addNotification(
        assignedAuthority.user_id,
        'New Waste Pickup Routed',
        `New request ${requestId} (${qty} ${unit} ${category.name}) from ${city} PIN ${pincode}.`,
        'authority_action',
        requestId
      );
    }

    // Audit log
    db.audit(
      req.user.id,
      req.user.full_name,
      'WASTE_REQUEST_SUBMITTED',
      `Submitted ${requestId} (${qty} ${unit} ${category.name}) -> Routed to ${newRequest.authority_name}`
    );

    return res.status(201).json({
      success: true,
      message: 'Waste collection request submitted successfully and automatically routed to the collection authority.',
      request: newRequest,
      routed_authority: assignedAuthority
    });
  } catch (err) {
    console.error('Waste submit error:', err);
    return res.status(500).json({ success: false, message: 'Server error while submitting waste request.' });
  }
});

// GET /api/waste/my-requests (Citizen)
router.get('/my-requests', requireAuth, (req, res) => {
  const requests = db.filter('requests', r => r.user_id === req.user.id);
  // Sort descending by created_at
  requests.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, requests });
});

// Middleware to enforce that an organisation must be approved by admin before accepting/verifying
function checkOrgApproved(req, res, next) {
  if (req.user.role === 'admin') return next();
  const rawUser = req.rawUser || db.getById('users', req.user.id);
  if (rawUser && (rawUser.approval_status === 'pending' || rawUser.approval_status === 'pending_approval' || rawUser.status === 'pending_approval')) {
    return res.status(403).json({
      success: false,
      message: 'Your organisation registration is currently pending administrator review and approval. You cannot accept or verify collections until your account is approved.'
    });
  }
  next();
}

// GET /api/waste/authority/requests (Organisation, Authority & Admin)
router.get('/authority/requests', requireAuth, requireRole('organisation', 'authority', 'admin'), (req, res) => {
  let requests = db.getAll('requests');

  // If logged in as authority / organisation, filter by authority's handled category or assignment
  if (req.user.role === 'authority' || req.user.role === 'organisation') {
    const rawUser = req.rawUser || db.getById('users', req.user.id);
    const authorityProfile = db.find('authorities', a => a.user_id === req.user.id || (rawUser.org_name && a.name === rawUser.org_name));
    
    // Check if pending
    const isPending = rawUser && (rawUser.approval_status === 'pending' || rawUser.status === 'pending_approval');

    if (authorityProfile) {
      requests = requests.filter(r =>
        r.assigned_authority_id === authorityProfile.id ||
        (authorityProfile.category_handled && r.category_id === `cat-${authorityProfile.category_handled}`)
      );
    } else if (rawUser.category_handled) {
      requests = requests.filter(r => r.category_id === `cat-${rawUser.category_handled}`);
    }

    // Attach pending warning flag to response if applicable
    if (isPending) {
      return res.json({
        success: true,
        requests: [],
        pending_approval: true,
        message: 'Your organisation account is pending administrator verification. Incoming requests will appear once approved.'
      });
    }
  }

  // Filter params
  const { category, status, pincode } = req.query;
  if (category) {
    requests = requests.filter(r => r.category_id === category);
  }
  if (status) {
    requests = requests.filter(r => r.status.toLowerCase() === status.toLowerCase());
  }
  if (pincode) {
    requests = requests.filter(r => r.pincode === pincode.trim());
  }

  requests.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, requests });
});

// POST /api/waste/requests/:id/accept (Organisation & Admin)
router.post('/requests/:id/accept', requireAuth, requireRole('organisation', 'authority', 'admin'), checkOrgApproved, (req, res) => {
  const request = db.getById('requests', req.params.id);
  if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });

  const updated = db.update('requests', request.id, {
    status: 'Accepted'
  });

  db.addNotification(
    request.user_id,
    'Request Accepted by Authority',
    `Your request ${request.id} has been accepted by ${request.authority_name}. Scheduling collection soon.`,
    'status',
    request.id
  );

  db.audit(req.user.id, req.user.full_name, 'REQUEST_ACCEPTED', `Accepted request ${request.id}`);
  return res.json({ success: true, message: 'Request accepted.', request: updated });
});

// POST /api/waste/requests/:id/reject (Organisation & Admin)
router.post('/requests/:id/reject', requireAuth, requireRole('organisation', 'authority', 'admin'), checkOrgApproved, (req, res) => {
  const { reason } = req.body;
  const request = db.getById('requests', req.params.id);
  if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });

  const updated = db.update('requests', request.id, {
    status: 'Rejected',
    rejected_reason: reason || 'Not meeting collection guidelines'
  });

  db.addNotification(
    request.user_id,
    'Request Rejected',
    `Your request ${request.id} was rejected: ${updated.rejected_reason}`,
    'status',
    request.id
  );

  db.audit(req.user.id, req.user.full_name, 'REQUEST_REJECTED', `Rejected ${request.id}: ${updated.rejected_reason}`);
  return res.json({ success: true, message: 'Request marked as rejected.', request: updated });
});

// POST /api/waste/requests/:id/schedule (Organisation & Admin)
router.post('/requests/:id/schedule', requireAuth, requireRole('organisation', 'authority', 'admin'), checkOrgApproved, (req, res) => {
  const { scheduled_date, notes } = req.body;
  if (!scheduled_date) {
    return res.status(400).json({ success: false, message: 'Please specify a scheduled collection date.' });
  }

  const request = db.getById('requests', req.params.id);
  if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });

  const updated = db.update('requests', request.id, {
    status: 'Collection Scheduled',
    scheduled_date,
    verification_notes: notes || null
  });

  db.addNotification(
    request.user_id,
    'Pickup Scheduled',
    `Pickup for request ${request.id} has been scheduled for ${scheduled_date}. Please keep the waste accessible.`,
    'status',
    request.id
  );

  db.audit(req.user.id, req.user.full_name, 'REQUEST_SCHEDULED', `Scheduled ${request.id} for ${scheduled_date}`);
  return res.json({ success: true, message: 'Collection scheduled successfully.', request: updated });
});

// POST /api/waste/requests/:id/collected (Organisation & Admin)
router.post('/requests/:id/collected', requireAuth, requireRole('organisation', 'authority', 'admin'), checkOrgApproved, (req, res) => {
  const request = db.getById('requests', req.params.id);
  if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });

  const updated = db.update('requests', request.id, {
    status: 'Collected'
  });

  db.addNotification(
    request.user_id,
    'Waste Collected – Awaiting Verification',
    `The collection team has picked up your waste for ${request.id}. Final quantity verification and point crediting is underway.`,
    'status',
    request.id
  );

  db.audit(req.user.id, req.user.full_name, 'REQUEST_COLLECTED', `Marked collected: ${request.id}`);
  return res.json({ success: true, message: 'Collection marked as completed. Awaiting verification.', request: updated });
});

// POST /api/waste/requests/:id/verify (Organisation & Admin)
// REAL VERIFICATION WORKFLOW: Reward points and XP are ONLY awarded here!
router.post('/requests/:id/verify', requireAuth, requireRole('organisation', 'authority', 'admin'), checkOrgApproved, upload.single('verification_photo'), (req, res) => {
  try {
    const { verified_qty, quality_rating = 'A', notes } = req.body;
    const request = db.getById('requests', req.params.id);
    if (!request) return res.status(404).json({ success: false, message: 'Request not found.' });

    if (request.status === 'Verified') {
      return res.status(400).json({ success: false, message: 'This collection request has already been verified.' });
    }

    const qty = parseFloat(verified_qty);
    if (isNaN(qty) || qty <= 0) {
      return res.status(400).json({ success: false, message: 'Please enter a valid verified weight/quantity.' });
    }

    // Determine verification photo / receipt
    let verification_photo = null;
    if (req.file) {
      verification_photo = '/uploads/' + req.file.filename;
    } else if (req.body.receipt_fallback) {
      verification_photo = req.body.receipt_fallback;
    }

    // Calculate Reward Points using active conversion settings or category default
    const settings = db.getSettings();
    const catRecord = db.getById('categories', request.category_id);
    const defaultRate = catRecord && catRecord.points_per_kg ? Number(catRecord.points_per_kg) : (request.category_id === 'cat-other' ? 6 : 10);
    const ratePerKg = (settings.reward_rates && settings.reward_rates[request.category_id]) || defaultRate;
    
    // Quality multiplier
    let multiplier = 1.0;
    if (quality_rating === 'A+') multiplier = 1.1;
    else if (quality_rating === 'A') multiplier = 1.0;
    else if (quality_rating === 'B') multiplier = 0.85;

    const calculatedPoints = Math.round(qty * ratePerKg * multiplier);

    // Update Request
    const updatedRequest = db.update('requests', request.id, {
      status: 'Verified',
      verified_qty: qty,
      verified_points: calculatedPoints,
      verification_notes: notes || `Verified by ${req.user.full_name}. Quality grade: ${quality_rating}`,
      verification_photo
    });

    // Credit Reward Points to User
    const user = db.getById('users', request.user_id);
    if (user) {
      const currentPoints = user.reward_points || 0;
      const newPoints = currentPoints + calculatedPoints;

      // Check user verification history for XP calculation
      const pastVerified = db.filter('requests', r => r.user_id === user.id && r.status === 'Verified' && r.id !== request.id);
      const isFirstVerified = pastVerified.length === 0;

      // XP Allocation Rules (Section 8 of specs):
      // First verified collection: 30 XP
      // Subsequent verified collection: 10 XP
      // Correct waste categorisation: 5 XP
      let earnedXp = isFirstVerified ? 30 : 10;
      earnedXp += 5; // Categorization bonus

      // Check consistent participation (e.g. 3rd verified collection)
      if (pastVerified.length + 1 >= 3 && (pastVerified.length + 1) % 3 === 0) {
        earnedXp += 15; // Consistency bonus
      }

      const newXp = (user.xp || 0) + earnedXp;

      db.update('users', user.id, {
        reward_points: newPoints,
        xp: newXp
      });

      // Insert Reward Transaction
      db.insert('reward_transactions', {
        user_id: user.id,
        request_id: request.id,
        points: calculatedPoints,
        type: 'credit',
        description: `Verified collection: ${qty} kg ${request.category_name} (${request.waste_type})`
      });

      // Insert XP Transaction
      db.insert('xp_transactions', {
        user_id: user.id,
        request_id: request.id,
        xp: earnedXp,
        reason: isFirstVerified
          ? 'First verified collection milestone (+30 XP) & correct categorization (+5 XP)'
          : `Verified waste collection (+10 XP) & correct categorization (+5 XP)${earnedXp > 15 ? ' + consistent participation bonus (+15 XP)' : ''}`
      });

      // Notification
      db.addNotification(
        user.id,
        'Waste Verified & Points Credited! 🎉',
        `Your collection ${request.id} was verified (${qty} kg). You earned +${calculatedPoints} Reward Points and +${earnedXp} Experience Points!`,
        'reward',
        request.id
      );

      // Audit Log
      db.audit(
        req.user.id,
        req.user.full_name,
        'COLLECTION_VERIFIED',
        `Verified ${request.id}: ${qty} kg -> Credited ${calculatedPoints} pts and ${earnedXp} XP to ${user.full_name}`
      );
    }

    return res.json({
      success: true,
      message: `Collection verified successfully! Credited ${calculatedPoints} Reward Points to user.`,
      request: updatedRequest,
      points_awarded: calculatedPoints
    });
  } catch (err) {
    console.error('Verification error:', err);
    return res.status(500).json({ success: false, message: 'Server error during collection verification.' });
  }
});

module.exports = router;
