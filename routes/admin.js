/**
 * routes/admin.js - Project Prithvi Comprehensive CMS & Administration API
 * Provides full Content Management, Record Management, User Management,
 * Founder Portfolio, Gallery, Milestones, and Achievements control.
 * Protected by strict backend role-based access control.
 */
const express = require('express');
const path = require('path');
const fs = require('fs');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const db = require('../data/database');
const { requireAuth, requireRole, sanitizeUser } = require('../middleware/auth');

const router = express.Router();

// Enforce administrative authentication on all routes in this file
router.use(requireAuth, requireRole('admin'));

// Configure Multer for persistent file uploads
const UPLOAD_ROOT = path.join(__dirname, '..', 'public', 'uploads');
if (!fs.existsSync(UPLOAD_ROOT)) {
  fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
}

const storage = multer.diskStorage({
  destination: function (req, file, cb) {
    const section = (req.body.section || req.query.section || 'general').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const targetDir = path.join(UPLOAD_ROOT, section);
    if (!fs.existsSync(targetDir)) {
      fs.mkdirSync(targetDir, { recursive: true });
    }
    cb(null, targetDir);
  },
  filename: function (req, file, cb) {
    const ext = path.extname(file.originalname).toLowerCase();
    const safeBase = path.basename(file.originalname, ext).replace(/[^a-z0-9_-]/gi, '_');
    const uniqueName = `${safeBase}-${Date.now()}${ext}`;
    cb(null, uniqueName);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: function (req, file, cb) {
    const allowedMimes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file format. Allowed formats: JPG, PNG, WEBP, GIF, PDF.'));
    }
  }
});

// ==========================================
// 1. FILE UPLOAD ENDPOINT
// ==========================================
router.post('/upload', upload.single('file'), (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded.' });
    }
    const section = (req.body.section || req.query.section || 'general').toLowerCase().replace(/[^a-z0-9_-]/g, '');
    const relativeUrl = `/uploads/${section}/${req.file.filename}`;
    db.audit(req.user.id, req.user.full_name, 'FILE_UPLOAD', `Uploaded ${req.file.originalname} -> ${relativeUrl}`);
    return res.json({
      success: true,
      message: 'File uploaded successfully.',
      file_url: relativeUrl,
      filename: req.file.filename,
      original_name: req.file.originalname,
      size: req.file.size
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: err.message || 'File upload failed.' });
  }
});

// ==========================================
// 2. DASHBOARD DYNAMIC METRICS
// ==========================================
router.get('/stats', (req, res) => {
  const users = db.getAll('users');
  const requests = db.getAll('requests');
  const authorities = db.getAll('authorities');
  const activities = db.getAll('student_activities');
  const gallery = db.getAll('gallery');
  const milestones = db.getAll('milestones');
  const achievements = db.getAll('achievements');

  const verifiedReqs = requests.filter(r => r.status === 'Verified');
  const totalVerifiedKg = verifiedReqs.reduce((sum, r) => sum + (Number(r.verified_qty) || 0), 0);
  const totalPointsDistributed = verifiedReqs.reduce((sum, r) => sum + (Number(r.verified_points) || 0), 0);

  const stats = {
    total_users: users.length,
    citizens_count: users.filter(u => u.role === 'citizen').length,
    students_count: users.filter(u => u.role === 'student').length,
    teachers_count: users.filter(u => u.role === 'teacher').length,
    parents_count: users.filter(u => u.role === 'parent').length,
    organisations_count: users.filter(u => u.role === 'organisation' || u.role === 'authority').length,
    authorities_count: authorities.filter(a => a.status === 'approved').length,
    pending_approvals_count: users.filter(u => u.status === 'pending_approval' || u.approval_status === 'pending_approval' || u.approval_status === 'pending').length,
    total_waste_requests: requests.length,
    verified_requests_count: verifiedReqs.length,
    pending_requests_count: requests.filter(r => ['Submitted', 'Awaiting Authority Response'].includes(r.status)).length,
    total_waste_kg: Math.round(totalVerifiedKg * 10) / 10,
    total_points_distributed: totalPointsDistributed,
    total_student_activities: activities.length,
    gallery_count: gallery.length,
    milestones_count: milestones.length,
    achievements_count: achievements.length
  };

  return res.json({ success: true, stats });
});

// ==========================================
// 3. USER MANAGEMENT (A)
// ==========================================
// GET /api/admin/users
router.get('/users', (req, res) => {
  let users = db.getAll('users');
  const { role, status, q } = req.query;

  if (role && role !== 'all') {
    const qRole = role.toLowerCase();
    users = users.filter(u => (u.role || '').toLowerCase() === qRole);
  }

  if (status && status !== 'all') {
    users = users.filter(u => (u.status || '').toLowerCase() === status.toLowerCase());
  }

  if (q) {
    const query = q.toLowerCase().trim();
    users = users.filter(u =>
      (u.full_name || '').toLowerCase().includes(query) ||
      (u.email || '').toLowerCase().includes(query) ||
      (u.mobile || '').includes(query) ||
      (u.city || '').toLowerCase().includes(query)
    );
  }

  return res.json({ success: true, users: users.map(u => sanitizeUser(u)), count: users.length });
});

// POST /api/admin/users (Add new user)
router.post('/users', (req, res) => {
  const {
    full_name, email, mobile, role = 'citizen', status = 'active', password, address, city, pincode,
    reward_points, xp, org_name, org_type, org_reg_no, school_name, class_grade, section, roll_no, child_name, designation
  } = req.body;
  if (!full_name || !email || !mobile || !password) {
    return res.status(400).json({ success: false, message: 'Full name, email, mobile, and password are required.' });
  }

  const existing = db.find('users', u => u.email.toLowerCase() === email.toLowerCase().trim());
  if (existing) {
    return res.status(400).json({ success: false, message: 'An account with this email address already exists.' });
  }

  const salt = bcrypt.genSaltSync(10);
  const password_hash = bcrypt.hashSync(password, salt);
  const normalizedRole = role.toLowerCase();

  const newUser = {
    full_name: full_name.trim(),
    email: email.toLowerCase().trim(),
    mobile: mobile.replace(/\D/g, ''),
    password_hash,
    role: normalizedRole,
    address: (address || '').trim(),
    city: (city || 'Balaghat').trim(),
    pincode: (pincode || '481001').replace(/\D/g, ''),
    status,
    approval_status: status === 'pending_approval' ? 'pending_approval' : 'approved',
    verified: status === 'active',
    reward_points: Number(reward_points) || 0,
    xp: Number(xp) || 0,
    must_change_password: false,
    created_at: new Date().toISOString()
  };

  if (org_name) newUser.org_name = org_name.trim();
  if (org_type) newUser.org_type = org_type.trim();
  if (org_reg_no) newUser.org_reg_no = org_reg_no.trim();
  if (school_name) newUser.school_name = school_name.trim();
  if (class_grade) { newUser.class_grade = class_grade.trim(); newUser.class_name = class_grade.trim(); }
  if (section) newUser.section = section.trim();
  if (roll_no) { newUser.roll_no = roll_no.trim(); newUser.roll_number = roll_no.trim(); }
  if (child_name) newUser.child_name = child_name.trim();
  if (designation) newUser.designation = designation.trim();

  const created = db.insert('users', newUser);

  if (normalizedRole === 'organisation' || normalizedRole === 'authority') {
    db.insert('authorities', {
      user_id: created.id,
      name: newUser.org_name || newUser.full_name,
      category_handled: 'non-agri',
      org_type: newUser.org_type || 'Waste Management Agency',
      org_reg_no: newUser.org_reg_no || '',
      contact_person: newUser.full_name,
      phone: created.mobile,
      email: created.email,
      service_areas: [created.pincode || 'All PIN Codes'],
      status: status === 'active' ? 'approved' : 'pending_approval'
    });
  }

  db.audit(req.user.id, req.user.full_name, 'USER_CREATED_BY_ADMIN', `Created ${newUser.role} user: ${newUser.full_name} (${newUser.email})`);

  return res.status(201).json({ success: true, message: 'User added successfully.', user: sanitizeUser(created) });
});

// PUT /api/admin/users/:id (Edit user)
router.put('/users/:id', (req, res) => {
  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  const {
    full_name, email, mobile, role, status, address, city, pincode, reset_password,
    reward_points, xp, school_name, class_grade, section, roll_no,
    org_name, org_type, org_reg_no, child_name, designation
  } = req.body;

  // Safeguard: Do not allow deactivating or changing role of the last super admin
  if (user.super_admin && (status === 'suspended' || (role && role !== 'admin'))) {
    const otherSuperAdmins = db.filter('users', u => u.super_admin && u.id !== user.id && u.status === 'active');
    if (otherSuperAdmins.length === 0) {
      return res.status(400).json({ success: false, message: 'Cannot deactivate or change the role of the only active Super Administrator.' });
    }
  }

  const updates = {};
  if (full_name) updates.full_name = full_name.trim();
  if (email && email.toLowerCase().trim() !== user.email.toLowerCase()) {
    const dup = db.find('users', u => u.id !== user.id && u.email.toLowerCase() === email.toLowerCase().trim());
    if (dup) return res.status(400).json({ success: false, message: 'Another account already uses this email.' });
    updates.email = email.toLowerCase().trim();
  }
  if (mobile !== undefined) updates.mobile = String(mobile).replace(/\D/g, '');
  if (role) updates.role = role.toLowerCase();
  if (status) {
    updates.status = status;
    if (status === 'active') {
      updates.approval_status = 'approved';
      updates.verified = true;
    } else if (status === 'pending_approval') {
      updates.approval_status = 'pending_approval';
      updates.verified = false;
    }
  }
  if (address !== undefined) updates.address = address.trim();
  if (city !== undefined) updates.city = city.trim();
  if (pincode !== undefined) updates.pincode = String(pincode).replace(/\D/g, '');
  if (reward_points !== undefined && !isNaN(Number(reward_points))) updates.reward_points = Math.max(0, Number(reward_points));
  if (xp !== undefined && !isNaN(Number(xp))) updates.xp = Math.max(0, Number(xp));
  if (school_name !== undefined) updates.school_name = school_name.trim();
  if (class_grade !== undefined) { updates.class_grade = class_grade.trim(); updates.class_name = class_grade.trim(); }
  if (section !== undefined) updates.section = section.trim();
  if (roll_no !== undefined) { updates.roll_no = roll_no.trim(); updates.roll_number = roll_no.trim(); }
  if (org_name !== undefined) updates.org_name = org_name.trim();
  if (org_type !== undefined) updates.org_type = org_type.trim();
  if (org_reg_no !== undefined) updates.org_reg_no = org_reg_no.trim();
  if (child_name !== undefined) updates.child_name = child_name.trim();
  if (designation !== undefined) updates.designation = designation.trim();

  if (reset_password) {
    if (reset_password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
    }
    updates.password_hash = bcrypt.hashSync(reset_password, 10);
    updates.must_change_password = true;
  }

  const updated = db.update('users', user.id, updates);

  // Sync authority status if organisation
  if ((updates.role || user.role) === 'organisation') {
    const authRec = db.find('authorities', a => a.user_id === user.id);
    if (authRec) {
      db.update('authorities', authRec.id, {
        name: updates.org_name || authRec.name,
        org_type: updates.org_type || authRec.org_type,
        status: updates.status === 'active' ? 'approved' : (updates.status || authRec.status)
      });
    }
  }

  db.audit(req.user.id, req.user.full_name, 'USER_UPDATED_BY_ADMIN', `Updated user ${updated.full_name} (${updated.email})`);

  return res.json({ success: true, message: 'User updated successfully.', user: sanitizeUser(updated) });
});

// DELETE /api/admin/users/:id (Remove user)
router.delete('/users/:id', (req, res) => {
  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  // Safeguard: Cannot delete self
  if (user.id === req.user.id) {
    return res.status(400).json({ success: false, message: 'You cannot delete your own administrative account.' });
  }

  // Safeguard: Cannot delete if last super admin
  if (user.super_admin) {
    const superAdmins = db.filter('users', u => u.super_admin && u.id !== user.id);
    if (superAdmins.length === 0) {
      return res.status(400).json({ success: false, message: 'Cannot delete the only Super Administrator.' });
    }
  }

  // Clean up linked authorities, parent links, and notifications in single atomic writes
  db.deleteWhere('authorities', a => a.user_id === user.id);
  db.deleteWhere('parent_student_links', l => l.parent_id === user.id || l.student_id === user.id);
  db.deleteWhere('notifications', n => n.user_id === user.id || n.related_id === user.id);

  db.delete('users', user.id);
  db.audit(req.user.id, req.user.full_name, 'USER_DELETED_BY_ADMIN', `Deleted account ${user.full_name} (${user.email})`);

  return res.json({ success: true, message: `Account for ${user.full_name} has been removed.` });
});

// ==========================================
// 4. RECORD MANAGEMENT (B)
// ==========================================
// GET /api/admin/records (Waste requests and submissions)
router.get('/records', (req, res) => {
  let requests = db.getAll('requests') || [];
  const { category, status, q } = req.query;

  if (category && category !== 'all') {
    requests = requests.filter(r => (r.category_id || '').toLowerCase() === category.toLowerCase() || (r.category_name || '').toLowerCase().includes(category.toLowerCase()));
  }

  if (status && status !== 'all') {
    requests = requests.filter(r => (r.status || '').toLowerCase() === status.toLowerCase());
  }

  if (q) {
    const query = q.toLowerCase().trim();
    requests = requests.filter(r =>
      (r.id || '').toLowerCase().includes(query) ||
      (r.user_name || '').toLowerCase().includes(query) ||
      (r.waste_type || '').toLowerCase().includes(query) ||
      (r.city || '').toLowerCase().includes(query) ||
      (r.pincode || '').includes(query)
    );
  }

  requests.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, records: requests, count: requests.length });
});

// POST /api/admin/records (Add waste record)
router.post('/records', (req, res) => {
  const { user_name, user_mobile, category_name, waste_type, estimated_qty, unit = 'kg', address, city, pincode, status = 'Verified', verified_qty, verified_points } = req.body;
  if (!user_name || !waste_type || !estimated_qty) {
    return res.status(400).json({ success: false, message: 'User name, waste type, and quantity are required.' });
  }

  const newRecord = {
    id: 'REQ-' + Date.now().toString().slice(-6),
    user_id: req.user.id,
    user_name: user_name.trim(),
    user_mobile: user_mobile ? user_mobile.replace(/\D/g, '') : '',
    category_id: req.body.category_id || 'cat-non-agri',
    category_name: category_name || 'Non-Agricultural Waste',
    waste_type: waste_type.trim(),
    estimated_qty: Number(estimated_qty),
    unit,
    address: (address || 'Balaghat').trim(),
    city: (city || 'Balaghat').trim(),
    pincode: (pincode || '481001').replace(/\D/g, ''),
    preferred_date: req.body.preferred_date || new Date().toISOString().split('T')[0],
    photo_url: req.body.photo_url || '/assets/sample-generic.jpg',
    description: req.body.description || 'Admin logged collection record',
    status,
    verified_qty: Number(verified_qty) || Number(estimated_qty),
    verified_points: Number(verified_points) || Math.round((Number(verified_qty) || Number(estimated_qty)) * 10),
    created_at: new Date().toISOString()
  };

  const created = db.insert('requests', newRecord);
  db.audit(req.user.id, req.user.full_name, 'RECORD_CREATED', `Created waste record ${created.id} for ${user_name}`);

  return res.status(201).json({ success: true, message: 'Waste record created successfully.', record: created });
});

// PUT /api/admin/records/:id (Edit waste record)
router.put('/records/:id', (req, res) => {
  const record = db.getById('requests', req.params.id);
  if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });

  const updates = { ...req.body };
  delete updates.id;
  delete updates.created_at;

  const updated = db.update('requests', record.id, updates);
  db.audit(req.user.id, req.user.full_name, 'RECORD_UPDATED', `Updated waste record ${record.id}`);

  return res.json({ success: true, message: 'Record updated successfully.', record: updated });
});

// DELETE /api/admin/records/:id (Delete waste record)
router.delete('/records/:id', (req, res) => {
  const record = db.getById('requests', req.params.id);
  if (!record) return res.status(404).json({ success: false, message: 'Record not found.' });

  db.delete('requests', record.id);
  db.audit(req.user.id, req.user.full_name, 'RECORD_DELETED', `Deleted record ${record.id}`);

  return res.json({ success: true, message: 'Record deleted successfully.' });
});

// ==========================================
// 5. ENVIRONMENTAL MANAGEMENT (C)
// ==========================================
// GET /api/admin/activities
router.get('/activities', (req, res) => {
  const activities = db.getAll('student_activities') || [];
  activities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, activities, count: activities.length });
});

// POST /api/admin/activities
router.post('/activities', (req, res) => {
  const { student_name, school_name, task_category, title, description, completion_date, status = 'verified_by_teacher' } = req.body;
  if (!student_name || !title || !task_category) {
    return res.status(400).json({ success: false, message: 'Student name, title, and task category are required.' });
  }

  const newActivity = {
    id: 'act-' + Date.now().toString().slice(-6),
    student_id: req.body.student_id || null,
    student_name: student_name.trim(),
    school_name: (school_name || 'PM SHRI Kendriya Vidyalaya Balaghat').trim(),
    team_name: req.body.team_name || 'Eco Warriors',
    task_category,
    title: title.trim(),
    description: (description || '').trim(),
    before_photo: req.body.before_photo || '',
    after_photo: req.body.after_photo || '',
    completion_date: completion_date || new Date().toISOString().split('T')[0],
    status,
    verified_by: req.user.full_name,
    teacher_feedback: req.body.teacher_feedback || 'Verified by Administration.',
    created_at: new Date().toISOString()
  };

  const created = db.insert('student_activities', newActivity);
  db.audit(req.user.id, req.user.full_name, 'ACTIVITY_CREATED', `Logged activity ${created.id}: ${title}`);

  return res.status(201).json({ success: true, message: 'Environmental activity added successfully.', activity: created });
});

// PUT /api/admin/activities/:id
router.put('/activities/:id', (req, res) => {
  const act = db.getById('student_activities', req.params.id);
  if (!act) return res.status(404).json({ success: false, message: 'Activity not found.' });

  const updates = { ...req.body };
  delete updates.id;
  delete updates.created_at;

  const updated = db.update('student_activities', act.id, updates);
  db.audit(req.user.id, req.user.full_name, 'ACTIVITY_UPDATED', `Updated activity ${act.id}`);

  return res.json({ success: true, message: 'Activity updated successfully.', activity: updated });
});

// DELETE /api/admin/activities/:id
router.delete('/activities/:id', (req, res) => {
  const act = db.getById('student_activities', req.params.id);
  if (!act) return res.status(404).json({ success: false, message: 'Activity not found.' });

  db.delete('student_activities', act.id);
  db.audit(req.user.id, req.user.full_name, 'ACTIVITY_DELETED', `Deleted activity ${act.id}`);

  return res.json({ success: true, message: 'Activity deleted successfully.' });
});

// ==========================================
// 6. WEBSITE CONTENT MANAGEMENT (CMS - D)
// ==========================================
// GET /api/admin/site-content
router.get('/site-content', (req, res) => {
  const content = db.getSiteContent();
  return res.json({ success: true, content });
});

// PUT /api/admin/site-content
router.put('/site-content', (req, res) => {
  const updates = req.body;
  const updated = db.updateSiteContent(updates);
  db.audit(req.user.id, req.user.full_name, 'SITE_CONTENT_UPDATED', 'Updated public website CMS content');

  return res.json({ success: true, message: 'Website content updated successfully.', content: updated });
});

// ==========================================
// 7. FOUNDER PORTFOLIO MANAGEMENT (Section 5 & 6)
// ==========================================
// GET /api/admin/founders
router.get('/founders', (req, res) => {
  const founders = db.getAll('founder_profiles') || [];
  founders.sort((a, b) => (a.order || 0) - (b.order || 0));
  return res.json({ success: true, founders });
});

// PUT /api/admin/founders/:id
router.put('/founders/:id', (req, res) => {
  const founder = db.getById('founder_profiles', req.params.id);
  if (!founder) return res.status(404).json({ success: false, message: 'Founder profile not found.' });

  const { name, designation, role, biography, photo_url, institution } = req.body;
  const updates = {};
  if (name) updates.name = name.trim();
  if (designation) updates.designation = designation.trim();
  if (role) updates.role = role.trim();
  if (biography) updates.biography = biography.trim();
  if (photo_url) updates.photo_url = photo_url.trim();
  if (institution) updates.institution = institution.trim();

  const updated = db.update('founder_profiles', founder.id, updates);
  db.audit(req.user.id, req.user.full_name, 'FOUNDER_PROFILE_UPDATED', `Updated founder profile: ${founder.name}`);

  return res.json({ success: true, message: 'Founder profile updated successfully.', founder: updated });
});

// ==========================================
// 8. PROJECT HISTORY MANAGEMENT (Milestones)
// ==========================================
// GET /api/admin/milestones
router.get('/milestones', (req, res) => {
  const milestones = db.getAll('milestones') || [];
  milestones.sort((a, b) => new Date(a.date || a.created_at) - new Date(b.date || b.created_at));
  return res.json({ success: true, milestones, count: milestones.length });
});

// POST /api/admin/milestones
router.post('/milestones', (req, res) => {
  const { title, date, description, photo_url, published = true, order = 0 } = req.body;
  if (!title || !description) {
    return res.status(400).json({ success: false, message: 'Milestone title and description are required.' });
  }

  const milestone = {
    title: title.trim(),
    date: date || new Date().toISOString().split('T')[0],
    description: description.trim(),
    photo_url: photo_url ? photo_url.trim() : '',
    published: published !== false,
    order: Number(order) || 0,
    created_at: new Date().toISOString()
  };

  const created = db.insert('milestones', milestone);
  db.audit(req.user.id, req.user.full_name, 'MILESTONE_CREATED', `Added milestone: ${title}`);

  return res.status(201).json({ success: true, message: 'Milestone added successfully.', milestone: created });
});

// PUT /api/admin/milestones/:id
router.put('/milestones/:id', (req, res) => {
  const milestone = db.getById('milestones', req.params.id);
  if (!milestone) return res.status(404).json({ success: false, message: 'Milestone not found.' });

  const updates = { ...req.body };
  delete updates.id;
  delete updates.created_at;

  const updated = db.update('milestones', milestone.id, updates);
  db.audit(req.user.id, req.user.full_name, 'MILESTONE_UPDATED', `Updated milestone: ${milestone.title}`);

  return res.json({ success: true, message: 'Milestone updated successfully.', milestone: updated });
});

// DELETE /api/admin/milestones/:id
router.delete('/milestones/:id', (req, res) => {
  const milestone = db.getById('milestones', req.params.id);
  if (!milestone) return res.status(404).json({ success: false, message: 'Milestone not found.' });

  db.delete('milestones', milestone.id);
  db.audit(req.user.id, req.user.full_name, 'MILESTONE_DELETED', `Deleted milestone: ${milestone.title}`);

  return res.json({ success: true, message: 'Milestone deleted successfully.' });
});

// ==========================================
// 9. ACHIEVEMENTS & CERTIFICATIONS MANAGEMENT
// ==========================================
// GET /api/admin/achievements
router.get('/achievements', (req, res) => {
  const achievements = db.getAll('achievements') || [];
  achievements.sort((a, b) => (a.order || 0) - (b.order || 0) || new Date(b.date || b.created_at) - new Date(a.date || a.created_at));
  return res.json({ success: true, achievements, count: achievements.length });
});

// POST /api/admin/achievements
router.post('/achievements', (req, res) => {
  const { title, issuing_org, date, description, category = 'Environmental', certificate_url, published = true, order = 0 } = req.body;
  if (!title || !issuing_org) {
    return res.status(400).json({ success: false, message: 'Title and issuing organization are required.' });
  }

  const achievement = {
    title: title.trim(),
    issuing_org: issuing_org.trim(),
    date: date || new Date().toISOString().split('T')[0],
    description: (description || '').trim(),
    category: category.trim(),
    certificate_url: certificate_url ? certificate_url.trim() : '',
    published: published !== false,
    order: Number(order) || 0,
    created_at: new Date().toISOString()
  };

  const created = db.insert('achievements', achievement);
  db.audit(req.user.id, req.user.full_name, 'ACHIEVEMENT_CREATED', `Added achievement: ${title}`);

  return res.status(201).json({ success: true, message: 'Achievement added successfully.', achievement: created });
});

// PUT /api/admin/achievements/:id
router.put('/achievements/:id', (req, res) => {
  const ach = db.getById('achievements', req.params.id);
  if (!ach) return res.status(404).json({ success: false, message: 'Achievement not found.' });

  const updates = { ...req.body };
  delete updates.id;
  delete updates.created_at;

  const updated = db.update('achievements', ach.id, updates);
  db.audit(req.user.id, req.user.full_name, 'ACHIEVEMENT_UPDATED', `Updated achievement: ${ach.title}`);

  return res.json({ success: true, message: 'Achievement updated successfully.', achievement: updated });
});

// DELETE /api/admin/achievements/:id
router.delete('/achievements/:id', (req, res) => {
  const ach = db.getById('achievements', req.params.id);
  if (!ach) return res.status(404).json({ success: false, message: 'Achievement not found.' });

  db.delete('achievements', ach.id);
  db.audit(req.user.id, req.user.full_name, 'ACHIEVEMENT_DELETED', `Deleted achievement: ${ach.title}`);

  return res.json({ success: true, message: 'Achievement deleted successfully.' });
});

// ==========================================
// 10. DEDICATED GALLERY MANAGEMENT (Section 4)
// ==========================================
// GET /api/admin/gallery
router.get('/gallery', (req, res) => {
  const gallery = db.getAll('gallery') || [];
  gallery.sort((a, b) => (a.order || 0) - (b.order || 0) || new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, gallery, count: gallery.length });
});

// POST /api/admin/gallery
router.post('/gallery', (req, res) => {
  const { title, description, category = 'Initiatives', image_url, published = true, order = 0 } = req.body;
  if (!title || !image_url) {
    return res.status(400).json({ success: false, message: 'Title and image URL are required.' });
  }

  const galleryItem = {
    title: title.trim(),
    description: (description || '').trim(),
    category: category.trim(),
    image_url: image_url.trim(),
    published: published !== false,
    order: Number(order) || 0,
    created_at: new Date().toISOString()
  };

  const created = db.insert('gallery', galleryItem);
  db.audit(req.user.id, req.user.full_name, 'GALLERY_ITEM_CREATED', `Added gallery photograph: ${title}`);

  return res.status(201).json({ success: true, message: 'Photograph added to gallery.', item: created });
});

// PUT /api/admin/gallery/:id
router.put('/gallery/:id', (req, res) => {
  const item = db.getById('gallery', req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Gallery item not found.' });

  const updates = { ...req.body };
  delete updates.id;
  delete updates.created_at;

  const updated = db.update('gallery', item.id, updates);
  db.audit(req.user.id, req.user.full_name, 'GALLERY_ITEM_UPDATED', `Updated gallery photograph: ${item.title}`);

  return res.json({ success: true, message: 'Gallery photograph updated.', item: updated });
});

// DELETE /api/admin/gallery/:id
router.delete('/gallery/:id', (req, res) => {
  const item = db.getById('gallery', req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Gallery item not found.' });

  db.delete('gallery', item.id);
  db.audit(req.user.id, req.user.full_name, 'GALLERY_ITEM_DELETED', `Deleted gallery item: ${item.title}`);

  return res.json({ success: true, message: 'Gallery item deleted successfully.' });
});

// ==========================================
// 11. AUDIT LOGS & SETTINGS
// ==========================================
router.get('/audit-logs', (req, res) => {
  const logs = db.getAll('audit_logs') || [];
  return res.json({ success: true, logs, count: logs.length });
});

router.get('/settings', (req, res) => {
  return res.json({ success: true, settings: db.getSettings(), categories: db.getAll('categories') });
});

router.put('/settings', (req, res) => {
  const current = db.getSettings() || {};
  const merged = {
    ...current,
    ...req.body,
    reward_rates: { ...(current.reward_rates || {}), ...(req.body.reward_rates || {}) },
    xp_rates: { ...(current.xp_rates || {}), ...(req.body.xp_rates || {}) }
  };
  const updated = db.updateSettings(merged);
  // Sync points_per_kg onto matching categories
  if (req.body.reward_rates) {
    Object.entries(req.body.reward_rates).forEach(([catId, pts]) => {
      if (db.getById('categories', catId)) {
        db.update('categories', catId, { points_per_kg: Number(pts) });
      }
    });
  }
  db.audit(req.user.id, req.user.full_name, 'SETTINGS_UPDATED', 'Updated platform configuration settings');
  return res.json({ success: true, message: 'Settings saved.', settings: updated });
});

// ==========================================
// 12. PLATFORM ANNOUNCEMENTS & BROADCAST
// ==========================================
router.get('/announcements', (req, res) => {
  const list = db.getAll('announcements') || [];
  list.sort((a, b) => new Date(b.created_at || b.date) - new Date(a.created_at || a.date));
  return res.json({ success: true, announcements: list });
});

router.post('/broadcast', (req, res) => {
  try {
    const { title, message, target_role } = req.body;
    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Announcement message is required.' });
    }

    const annTitle = title && title.trim() ? title.trim() : 'Official Platform Announcement';
    const role = target_role || 'all';

    const newAnnouncement = {
      id: 'ann-' + Date.now(),
      title: annTitle,
      body: message.trim(),
      message: message.trim(),
      date: new Date().toISOString().split('T')[0],
      target_role: role,
      created_by: req.user.full_name || 'Administration',
      created_at: new Date().toISOString()
    };

    // Insert into announcements
    db.insert('announcements', newAnnouncement);

    // Push notification to targeted users
    const users = db.getAll('users');
    const target = role.toLowerCase();
    users.forEach(u => {
      const r = (u.role || '').toLowerCase();
      const matches = target === 'all' || r === target ||
        (target === 'organisation' && r === 'authority') ||
        (target === 'corporation' && (r === 'organisation' || r === 'authority')) ||
        (target === 'user' && r === 'citizen') ||
        (target === 'citizen' && r === 'user');
      if (matches) {
        db.addNotification(u.id, annTitle, message.trim(), 'announcement', newAnnouncement.id);
      }
    });

    db.audit(req.user.id, req.user.full_name || 'Admin', 'ANNOUNCEMENT_BROADCAST', `Broadcasted announcement "${annTitle}" to ${role}`);

    return res.status(201).json({
      success: true,
      message: 'Official announcement broadcasted successfully!',
      announcement: newAnnouncement
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to broadcast announcement: ' + err.message });
  }
});

router.delete('/announcements/:id', (req, res) => {
  const item = db.getById('announcements', req.params.id);
  if (!item) {
    return res.status(404).json({ success: false, message: 'Announcement not found.' });
  }
  db.delete('announcements', req.params.id);

  // Thorough cleanup: delete all notifications linked by related_id OR matching announcement title/message
  db.deleteWhere('notifications', n =>
    n.related_id === req.params.id ||
    (n.type === 'announcement' && n.title === item.title && (n.message === item.message || n.message === item.body))
  );

  db.audit(req.user.id, req.user.full_name || 'Admin', 'DELETE_ANNOUNCEMENT', `Deleted announcement: ${item.title}`);
  return res.json({ success: true, message: 'Announcement deleted permanently from platform.' });
});

router.put('/announcements/:id', (req, res) => {
  const item = db.getById('announcements', req.params.id);
  if (!item) return res.status(404).json({ success: false, message: 'Announcement not found.' });
  const { title, message, target_role } = req.body;
  const updated = db.update('announcements', req.params.id, {
    title: title ? title.trim() : item.title,
    message: message ? message.trim() : item.message,
    body: message ? message.trim() : item.body,
    target_role: target_role || item.target_role
  });
  db.audit(req.user.id, req.user.full_name || 'Admin', 'UPDATE_ANNOUNCEMENT', `Updated announcement: ${updated.title}`);
  return res.json({ success: true, message: 'Announcement updated successfully.', announcement: updated });
});

router.delete('/announcements', (req, res) => {
  const removedAnns = db.deleteWhere('announcements', () => true);
  const removedNotifs = db.deleteWhere('notifications', n => n.type === 'announcement');
  db.audit(req.user.id, req.user.full_name || 'Admin', 'CLEAR_ALL_ANNOUNCEMENTS', `Cleared all ${removedAnns} announcements and ${removedNotifs} announcement notifications.`);
  return res.json({ success: true, message: 'All announcements and announcement alerts cleared cleanly.' });
});

// ==========================================
// 14. UNIFIED PENDING APPROVALS (Organisation, Teacher, Parent, Student)
// ==========================================
router.get('/pending-approvals', (req, res) => {
  const users = db.getAll('users') || [];
  const authorities = db.getAll('authorities') || [];
  const links = db.getAll('parent_student_links') || [];

  const pendingUsers = users
    .filter(u =>
      u.status === 'pending_approval' ||
      u.approval_status === 'pending_approval' ||
      u.approval_status === 'pending'
    )
    .map(u => {
      const safe = sanitizeUser(u);
      if (u.role === 'organisation' || u.role === 'authority') {
        const auth = authorities.find(a => a.user_id === u.id);
        if (auth) safe.authority_id = auth.id;
      }
      if (u.role === 'parent') {
        const lnk = links.find(l => l.parent_id === u.id);
        if (lnk) safe.link_id = lnk.id;
      }
      return safe;
    })
    .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const pendingLinks = links.filter(l => l.status === 'pending_approval' || l.status === 'pending_verification');

  return res.json({
    success: true,
    pending_accounts: pendingUsers,
    pending_links: pendingLinks,
    counts: {
      total: pendingUsers.length,
      organisation: pendingUsers.filter(u => u.role === 'organisation' || u.role === 'authority').length,
      teacher: pendingUsers.filter(u => u.role === 'teacher' || u.role === 'school').length,
      parent: pendingUsers.filter(u => u.role === 'parent').length,
      student: pendingUsers.filter(u => u.role === 'student').length,
      citizen: pendingUsers.filter(u => u.role === 'citizen').length
    }
  });
});

router.post('/approve-account/:id', (req, res) => {
  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User account not found.' });

  const { student_id } = req.body || {};

  const updated = db.update('users', user.id, {
    status: 'active',
    approval_status: 'approved',
    verified: true,
    rejected_reason: null
  });

  // Activate authority entry for organisation
  if (user.role === 'organisation' || user.role === 'authority') {
    const authRec = db.find('authorities', a => a.user_id === user.id || (a.email && a.email.toLowerCase() === user.email.toLowerCase()));
    if (authRec) {
      db.update('authorities', authRec.id, { status: 'approved' });
    } else {
      db.insert('authorities', {
        user_id: user.id,
        name: user.org_name || user.full_name,
        category_handled: user.category_handled || 'non-agri',
        org_type: user.org_type || 'Waste Management Agency',
        org_reg_no: user.org_reg_no || '',
        contact_person: user.authorized_rep_name || user.full_name,
        phone: user.mobile,
        email: user.email,
        service_areas: [user.pincode || 'All PIN Codes'],
        status: 'approved'
      });
    }
  }

  // Verify parent-student link when approving parent
  if (user.role === 'parent') {
    const existingLink = db.find('parent_student_links', l => l.parent_id === user.id);
    const targetStudentId = student_id || (existingLink && existingLink.student_id) || null;
    let resolvedStudent = targetStudentId ? db.getById('users', targetStudentId) : null;
    if (!resolvedStudent && user.child_name) {
      resolvedStudent = db.find('users', u => u.role === 'student' && (u.full_name || '').toLowerCase() === user.child_name.toLowerCase());
    }
    if (existingLink) {
      db.update('parent_student_links', existingLink.id, {
        status: 'verified',
        student_id: resolvedStudent ? resolvedStudent.id : existingLink.student_id,
        student_name: resolvedStudent ? resolvedStudent.full_name : existingLink.student_name
      });
    } else {
      db.insert('parent_student_links', {
        id: 'lnk-' + Date.now().toString().slice(-6),
        parent_id: user.id,
        parent_name: user.full_name,
        parent_email: user.email,
        student_id: resolvedStudent ? resolvedStudent.id : null,
        student_name: resolvedStudent ? resolvedStudent.full_name : (user.child_name || 'Student Cadet'),
        school_name: user.child_school_name || 'PM SHRI Kendriya Vidyalaya Balaghat',
        relationship: user.relationship || 'Parent',
        status: 'verified'
      });
    }
  }

  // Clear pending approval notifications for admins related to this user
  db.deleteWhere('notifications', n => n.type === 'approval' && n.related_id === user.id);

  db.addNotification(
    user.id,
    'Account Registration Approved! ✅',
    `Welcome ${user.org_name || user.full_name}! Your ${user.role} account has been verified and activated by Project Prithvi Administration.`,
    'approval_result',
    user.id
  );

  db.audit(req.user.id, req.user.full_name || 'Admin', 'ACCOUNT_APPROVED', `Approved ${user.role} account: ${user.org_name || user.full_name} (${user.email})`);

  return res.json({
    success: true,
    message: `${user.org_name || user.full_name} (${user.role}) has been officially approved and activated!`,
    user: sanitizeUser(updated)
  });
});

router.post('/reject-account/:id', (req, res) => {
  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User account not found.' });

  const reason = (req.body && req.body.reason) ? req.body.reason.trim() : 'Registration verification declined by administrator.';

  const updated = db.update('users', user.id, {
    status: 'rejected',
    approval_status: 'rejected',
    verified: false,
    rejected_reason: reason
  });

  if (user.role === 'organisation' || user.role === 'authority') {
    const authRec = db.find('authorities', a => a.user_id === user.id);
    if (authRec) db.update('authorities', authRec.id, { status: 'rejected' });
  }

  if (user.role === 'parent') {
    const linkRec = db.find('parent_student_links', l => l.parent_id === user.id);
    if (linkRec) db.update('parent_student_links', linkRec.id, { status: 'rejected' });
  }

  db.deleteWhere('notifications', n => n.type === 'approval' && n.related_id === user.id);

  db.addNotification(
    user.id,
    'Registration Declined',
    `Your ${user.role} registration could not be approved. Reason: ${reason}`,
    'approval_result',
    user.id
  );

  db.audit(req.user.id, req.user.full_name || 'Admin', 'ACCOUNT_REJECTED', `Rejected ${user.role} account: ${user.email}. Reason: ${reason}`);

  return res.json({
    success: true,
    message: `Account for ${user.org_name || user.full_name} has been rejected.`,
    user: sanitizeUser(updated)
  });
});

// ==========================================
// 15. PARENT-STUDENT LINKS MANAGEMENT
// ==========================================
router.get('/parent-links', (req, res) => {
  const links = db.getAll('parent_student_links') || [];
  const parents = db.filter('users', u => u.role === 'parent').map(sanitizeUser);
  const students = db.filter('users', u => u.role === 'student').map(sanitizeUser);
  return res.json({ success: true, links, parents, students });
});

router.post('/parent-links', (req, res) => {
  const { parent_id, student_id, relationship = 'Parent', status = 'verified' } = req.body;
  if (!parent_id || !student_id) {
    return res.status(400).json({ success: false, message: 'Both parent and student must be selected.' });
  }
  const parent = db.getById('users', parent_id);
  const student = db.getById('users', student_id);
  if (!parent || !student) {
    return res.status(404).json({ success: false, message: 'Parent or student account not found.' });
  }

  const newLink = {
    id: 'lnk-' + Date.now().toString().slice(-6),
    parent_id: parent.id,
    parent_name: parent.full_name,
    parent_email: parent.email,
    student_id: student.id,
    student_name: student.full_name,
    school_name: student.school_name || 'PM SHRI Kendriya Vidyalaya Balaghat',
    relationship,
    status,
    created_at: new Date().toISOString()
  };

  const created = db.insert('parent_student_links', newLink);
  if (parent.status === 'pending_approval') {
    db.update('users', parent.id, { status: 'active', approval_status: 'approved', verified: true });
  }
  db.audit(req.user.id, req.user.full_name, 'PARENT_STUDENT_LINKED', `Linked parent ${parent.full_name} to student ${student.full_name}`);
  return res.status(201).json({ success: true, message: 'Parent and student linked successfully.', link: created });
});

router.put('/parent-links/:id', (req, res) => {
  const existing = db.getById('parent_student_links', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Link record not found.' });
  const { student_id, status, relationship } = req.body;
  const updates = {};
  if (student_id) {
    const stu = db.getById('users', student_id);
    if (stu) {
      updates.student_id = stu.id;
      updates.student_name = stu.full_name;
      updates.school_name = stu.school_name || existing.school_name;
    }
  }
  if (status) updates.status = status;
  if (relationship) updates.relationship = relationship;

  const updated = db.update('parent_student_links', existing.id, updates);
  db.audit(req.user.id, req.user.full_name, 'PARENT_LINK_UPDATED', `Updated parent link ${existing.id}`);
  return res.json({ success: true, message: 'Parent-student link updated.', link: updated });
});

router.delete('/parent-links/:id', (req, res) => {
  const existing = db.getById('parent_student_links', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Link not found.' });
  db.delete('parent_student_links', existing.id);
  db.audit(req.user.id, req.user.full_name, 'PARENT_LINK_DELETED', `Deleted parent link ${existing.id}`);
  return res.json({ success: true, message: 'Parent-student link removed.' });
});

// ==========================================
// 16. COLLECTION PARTNERS / AUTHORITIES CRUD
// ==========================================
router.get('/authorities', (req, res) => {
  const authorities = db.getAll('authorities') || [];
  return res.json({ success: true, authorities });
});

router.post('/authorities', (req, res) => {
  const { name, org_type, category_handled = 'non-agri', contact_person, phone, email, service_areas, status = 'approved' } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'Partner name is required.' });
  const areas = Array.isArray(service_areas)
    ? service_areas
    : String(service_areas || '481001').split(',').map(s => s.trim()).filter(Boolean);

  const created = db.insert('authorities', {
    id: 'auth-' + Date.now().toString().slice(-6),
    name: name.trim(),
    org_type: (org_type || 'Waste Management Agency').trim(),
    category_handled,
    contact_person: (contact_person || '').trim(),
    phone: (phone || '').trim(),
    email: (email || '').trim(),
    service_areas: areas,
    status
  });
  db.audit(req.user.id, req.user.full_name, 'AUTHORITY_ADDED', `Added collection partner: ${created.name}`);
  return res.status(201).json({ success: true, message: 'Collection partner added.', authority: created });
});

router.put('/authorities/:id', (req, res) => {
  const existing = db.getById('authorities', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Authority not found.' });
  const updates = { ...req.body };
  delete updates.id;
  if (typeof updates.service_areas === 'string') {
    updates.service_areas = updates.service_areas.split(',').map(s => s.trim()).filter(Boolean);
  }
  const updated = db.update('authorities', existing.id, updates);
  db.audit(req.user.id, req.user.full_name, 'AUTHORITY_UPDATED', `Updated partner: ${updated.name}`);
  return res.json({ success: true, message: 'Collection partner updated.', authority: updated });
});

router.delete('/authorities/:id', (req, res) => {
  const existing = db.getById('authorities', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Authority not found.' });
  db.delete('authorities', existing.id);
  db.audit(req.user.id, req.user.full_name, 'AUTHORITY_DELETED', `Removed partner: ${existing.name}`);
  return res.json({ success: true, message: 'Collection partner deleted.' });
});

// ==========================================
// 17. WASTE CATEGORIES CRUD & SCHOOL TEAMS CMS
// ==========================================
router.get('/categories', (req, res) => {
  return res.json({ success: true, categories: db.getAll('categories') || [] });
});

router.post('/categories', (req, res) => {
  const { name, description, target_authority, points_per_kg = 10, active = true } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'Category name is required.' });
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
  const created = db.insert('categories', {
    id: 'cat-' + slug + '-' + Date.now().toString().slice(-3),
    name: name.trim(),
    slug,
    description: (description || '').trim(),
    target_authority: (target_authority || 'Municipal Special Collection Unit').trim(),
    points_per_kg: Number(points_per_kg) || 10,
    active: active !== false
  });
  db.audit(req.user.id, req.user.full_name, 'CATEGORY_CREATED', `Created waste category: ${created.name}`);
  return res.status(201).json({ success: true, message: 'Waste category added.', category: created });
});

router.put('/categories/:id', (req, res) => {
  const existing = db.getById('categories', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Category not found.' });
  const updates = {};
  if (req.body.name) updates.name = req.body.name.trim();
  if (req.body.description !== undefined) updates.description = req.body.description.trim();
  if (req.body.target_authority !== undefined) updates.target_authority = req.body.target_authority.trim();
  if (req.body.points_per_kg !== undefined) {
    const pts = Number(req.body.points_per_kg);
    updates.points_per_kg = pts;
    const currentSettings = db.getSettings();
    const reward_rates = { ...(currentSettings.reward_rates || {}), [existing.id]: pts };
    db.updateSettings({ reward_rates });
  }
  if (req.body.active !== undefined) updates.active = !!req.body.active;

  const updated = db.update('categories', existing.id, updates);
  db.audit(req.user.id, req.user.full_name, 'CATEGORY_UPDATED', `Updated waste category: ${updated.name}`);
  return res.json({ success: true, message: 'Category updated successfully.', category: updated });
});

router.delete('/categories/:id', (req, res) => {
  const existing = db.getById('categories', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Category not found.' });
  db.delete('categories', existing.id);
  db.audit(req.user.id, req.user.full_name, 'CATEGORY_DELETED', `Deleted category: ${existing.name}`);
  return res.json({ success: true, message: 'Waste category deleted.' });
});

router.get('/teams', (req, res) => {
  return res.json({ success: true, teams: db.getAll('teams') || [] });
});

router.put('/teams/:id', (req, res) => {
  const existing = db.getById('teams', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Team not found.' });
  const updates = {};
  if (req.body.name) updates.name = req.body.name.trim();
  if (req.body.leader_name !== undefined) updates.leader_name = req.body.leader_name.trim();
  if (req.body.theme_color) updates.theme_color = req.body.theme_color.trim();
  const updated = db.update('teams', existing.id, updates);
  db.audit(req.user.id, req.user.full_name, 'TEAM_UPDATED', `Updated school team: ${updated.name}`);
  return res.json({ success: true, message: 'Team updated.', team: updated });
});

// ==========================================
// 13. REWARDS PRODUCTS MANAGEMENT
// ==========================================
router.get('/products', (req, res) => {
  const products = db.getAll('products') || [];
  return res.json({ success: true, products });
});

router.post('/products', (req, res) => {
  const { name, category, description, points, stock, image_icon, active } = req.body;
  if (!name || !points) {
    return res.status(400).json({ success: false, message: 'Name and points are required.' });
  }

  const newProd = {
    id: 'prod-' + Date.now(),
    name: name.trim(),
    category: category || 'General',
    description: description || '',
    points: parseInt(points, 10),
    stock: parseInt(stock || 0, 10),
    image_icon: image_icon || 'box',
    active: active !== false,
    created_at: new Date().toISOString()
  };

  db.insert('products', newProd);
  db.audit(req.user.id, req.user.full_name || 'Admin', 'ADD_PRODUCT', `Added reward product: ${newProd.name}`);
  return res.status(201).json({ success: true, message: 'Product added successfully.', product: newProd });
});

router.put('/products/:id', (req, res) => {
  const existing = db.getById('products', req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Product not found.' });
  }

  const updated = db.update('products', req.params.id, {
    ...req.body,
    points: req.body.points !== undefined ? parseInt(req.body.points, 10) : existing.points,
    stock: req.body.stock !== undefined ? parseInt(req.body.stock, 10) : existing.stock,
    updated_at: new Date().toISOString()
  });

  db.audit(req.user.id, req.user.full_name || 'Admin', 'UPDATE_PRODUCT', `Updated reward product: ${existing.name}`);
  return res.json({ success: true, message: 'Product updated successfully.', product: updated });
});

router.delete('/products/:id', (req, res) => {
  const existing = db.getById('products', req.params.id);
  if (!existing) {
    return res.status(404).json({ success: false, message: 'Product not found.' });
  }

  db.delete('products', req.params.id);
  db.audit(req.user.id, req.user.full_name || 'Admin', 'DELETE_PRODUCT', `Deleted reward product: ${existing.name}`);
  return res.json({ success: true, message: 'Product deleted successfully.' });
});

module.exports = router;
