const express = require('express');
const db = require('../data/database');
const { requireAuth, requireRole, sanitizeUser } = require('../middleware/auth');

const router = express.Router();

// All routes here require admin role
router.use(requireAuth, requireRole('admin'));

// GET /api/admin/stats
router.get('/stats', (req, res) => {
  const users = db.getAll('users');
  const requests = db.getAll('requests');
  const authorities = db.getAll('authorities');
  const redemptions = db.getAll('redemptions');
  const evaluations = db.getAll('evaluations');
  const products = db.getAll('products');

  const verifiedReqs = requests.filter(r => r.status === 'Verified');
  const totalVerifiedKg = verifiedReqs.reduce((sum, r) => sum + (r.verified_qty || 0), 0);
  const totalPointsDistributed = verifiedReqs.reduce((sum, r) => sum + (r.verified_points || 0), 0);

  const stats = {
    total_users: users.length,
    citizens_count: users.filter(u => u.role === 'citizen').length,
    authorities_count: authorities.length,
    schools_count: db.getAll('schools').length,
    total_waste_requests: requests.length,
    verified_requests_count: verifiedReqs.length,
    pending_requests_count: requests.filter(r => ['Submitted', 'Awaiting Authority Response'].includes(r.status)).length,
    total_waste_kg: Math.round(totalVerifiedKg * 10) / 10,
    total_points_distributed: totalPointsDistributed,
    active_store_products: products.filter(p => p.active !== false).length,
    pending_redemptions: redemptions.filter(r => r.status === 'Pending').length,
    school_evaluations_count: evaluations.length
  };

  return res.json({ success: true, stats });
});

// GET /api/admin/users
router.get('/users', (req, res) => {
  let users = db.getAll('users');
  if (req.query.role) {
    const qRole = req.query.role.toLowerCase();
    users = users.filter(u => {
      const r = (u.role || '').toLowerCase();
      if (qRole === 'teacher') return r === 'teacher' || r === 'school';
      if (qRole === 'organisation') return r === 'organisation' || r === 'authority';
      if (qRole === 'citizen') return r === 'citizen' || r === 'local_user';
      return r === qRole;
    });
  }
  const safeUsers = users.map(u => sanitizeUser(u));
  return res.json({ success: true, users: safeUsers });
});

// PUT /api/admin/users/:id/role
router.put('/users/:id/role', (req, res) => {
  const { role } = req.body;
  const validRoles = ['student', 'parent', 'teacher', 'school', 'organisation', 'authority', 'citizen', 'local_user', 'admin'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ success: false, message: 'Invalid role.' });
  }

  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  const updated = db.update('users', user.id, { role });
  db.audit(req.user.id, req.user.full_name, 'USER_ROLE_CHANGED', `Changed role of ${user.full_name} (${user.email}) to ${role}`);

  return res.json({ success: true, message: `Role updated to ${role}.`, user: sanitizeUser(updated) });
});

// PUT /api/admin/users/:id/status
router.put('/users/:id/status', (req, res) => {
  const { status } = req.body;
  if (!['active', 'suspended'].includes(status)) {
    return res.status(400).json({ success: false, message: 'Status must be active or suspended.' });
  }

  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  const updated = db.update('users', user.id, { status });
  db.audit(req.user.id, req.user.full_name, 'USER_STATUS_CHANGED', `Updated status of ${user.full_name} to ${status}`);

  return res.json({ success: true, message: `User status updated to ${status}.`, user: sanitizeUser(updated) });
});

// GET /api/admin/authorities
router.get('/authorities', (req, res) => {
  const authorities = db.getAll('authorities');
  return res.json({ success: true, authorities });
});

// POST /api/admin/authorities
router.post('/authorities', (req, res) => {
  const { name, category_handled, contact_person, phone, email, service_areas } = req.body;
  if (!name || !category_handled || !contact_person) {
    return res.status(400).json({ success: false, message: 'Name, category handled, and contact person are required.' });
  }

  const areas = Array.isArray(service_areas)
    ? service_areas
    : (service_areas || '').split(',').map(s => s.trim()).filter(Boolean);

  const newAuthority = {
    id: 'auth-' + Date.now().toString().slice(-6),
    user_id: null,
    name: name.trim(),
    category_handled,
    contact_person: contact_person.trim(),
    phone: phone ? phone.trim() : '',
    email: email ? email.trim() : '',
    service_areas: areas.length > 0 ? areas : ['All PIN Codes'],
    status: 'approved',
    created_at: new Date().toISOString()
  };

  const created = db.insert('authorities', newAuthority);
  db.audit(req.user.id, req.user.full_name, 'AUTHORITY_CREATED', `Registered authority: ${name}`);

  return res.status(201).json({ success: true, message: 'Authority added successfully.', authority: created });
});

// GET /api/admin/settings
router.get('/settings', (req, res) => {
  const settings = db.getSettings();
  const categories = db.getAll('categories');
  return res.json({ success: true, settings, categories });
});

// PUT /api/admin/settings
router.put('/settings', (req, res) => {
  const { reward_rates, xp_rates, demo_mode } = req.body;

  const currentSettings = db.getSettings();
  const updates = {};

  if (reward_rates) {
    updates.reward_rates = { ...currentSettings.reward_rates, ...reward_rates };
  }
  if (xp_rates) {
    updates.xp_rates = { ...currentSettings.xp_rates, ...xp_rates };
  }
  if (demo_mode !== undefined) {
    updates.demo_mode = !!demo_mode;
  }

  const updated = db.updateSettings(updates);
  db.audit(req.user.id, req.user.full_name, 'SETTINGS_UPDATED', `Updated system point conversion and platform configurations`);

  return res.json({ success: true, message: 'System configurations updated successfully.', settings: updated });
});

// GET /api/admin/audit-logs
router.get('/audit-logs', (req, res) => {
  const logs = db.getAll('audit_logs');
  return res.json({ success: true, logs });
});

// GET /api/admin/pending-approvals (Teachers & Organisations awaiting verification)
router.get('/pending-approvals', (req, res) => {
  const users = db.getAll('users');
  const pending = users.filter(u =>
    u.approval_status === 'pending' ||
    u.approval_status === 'pending_approval' ||
    u.status === 'pending_approval' ||
    (u.verified === false && u.role !== 'citizen')
  );
  const safeList = pending.map(u => sanitizeUser(u));
  return res.json({ success: true, pending: safeList, pending_accounts: safeList });
});

// POST /api/admin/approve-account/:id (Approve teacher or organisation)
router.post('/approve-account/:id', (req, res) => {
  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  const updated = db.update('users', user.id, {
    approval_status: 'approved',
    status: 'active',
    verified: true
  });

  // If organisation, also update authority record
  if (user.role === 'organisation' || user.role === 'authority') {
    const authRecord = db.find('authorities', a => a.user_id === user.id || a.email === user.email);
    if (authRecord) {
      db.update('authorities', authRecord.id, { status: 'approved' });
    }
  }

  db.addNotification(
    user.id,
    'Account Approved! 🎉',
    `Your ${user.role} registration has been reviewed and officially approved by platform administration. You now have full operational access.`,
    'account_approval'
  );

  db.audit(req.user.id, req.user.full_name, 'ACCOUNT_APPROVED', `Approved ${user.role} account for ${user.full_name} (${user.email})`);

  return res.json({ success: true, message: `Account for ${user.full_name} has been approved.`, user: sanitizeUser(updated) });
});

// POST /api/admin/reject-account/:id
router.post('/reject-account/:id', (req, res) => {
  const { reason } = req.body;
  const user = db.getById('users', req.params.id);
  if (!user) return res.status(404).json({ success: false, message: 'User not found.' });

  const updated = db.update('users', user.id, {
    approval_status: 'rejected',
    status: 'rejected'
  });

  db.addNotification(
    user.id,
    'Account Registration Status',
    `Your ${user.role} application was not approved. Reason: ${reason || 'Verification criteria not met.'}`,
    'account_approval'
  );

  db.audit(req.user.id, req.user.full_name, 'ACCOUNT_REJECTED', `Rejected ${user.role} account for ${user.full_name}: ${reason}`);

  return res.json({ success: true, message: `Account for ${user.full_name} rejected.`, user: sanitizeUser(updated) });
});

// GET /api/admin/parent-links
router.get('/parent-links', (req, res) => {
  const links = db.getAll('parent_student_links');
  return res.json({ success: true, links });
});

// POST /api/admin/link-parent-student
router.post('/link-parent-student', (req, res) => {
  const { parent_id, student_id, relationship = 'Parent' } = req.body;
  if (!parent_id || !student_id) {
    return res.status(400).json({ success: false, message: 'Parent ID and Student ID are required.' });
  }

  const parent = db.getById('users', parent_id);
  const student = db.getById('users', student_id);

  if (!parent || parent.role !== 'parent') {
    return res.status(400).json({ success: false, message: 'Invalid parent account.' });
  }
  if (!student || student.role !== 'student') {
    return res.status(400).json({ success: false, message: 'Invalid student account.' });
  }

  const existingLink = db.find('parent_student_links', l => l.parent_id === parent.id && l.student_id === student.id);
  if (existingLink) {
    db.update('parent_student_links', existingLink.id, { status: 'verified' });
    return res.json({ success: true, message: 'Parent-student link verified.', link: existingLink });
  }

  const newLink = {
    parent_id: parent.id,
    student_id: student.id,
    student_name: student.full_name,
    school_name: student.school_name,
    class_grade: student.class_grade,
    relationship,
    status: 'verified',
    verified_at: new Date().toISOString()
  };

  const created = db.insert('parent_student_links', newLink);
  db.audit(req.user.id, req.user.full_name, 'PARENT_STUDENT_LINKED', `Linked parent ${parent.full_name} with student ${student.full_name}`);

  return res.status(201).json({ success: true, message: 'Parent-student link established successfully.', link: created });
});

// POST /api/admin/broadcast
router.post('/broadcast', (req, res) => {
  const { title, message, target_role } = req.body;
  if (!title || !message) {
    return res.status(400).json({ success: false, message: 'Title and message are required.' });
  }

  const allUsers = db.getAll('users');
  const recipients = target_role && target_role !== 'all'
    ? allUsers.filter(u => u.role === target_role)
    : allUsers;

  recipients.forEach(u => {
    db.addNotification(u.id, title, message, 'announcement');
  });

  db.audit(req.user.id, req.user.full_name, 'BROADCAST_SENT', `Sent broadcast "${title}" to ${recipients.length} users`);

  return res.json({
    success: true,
    message: `Broadcast message sent to ${recipients.length} users.`
  });
});

module.exports = router;
