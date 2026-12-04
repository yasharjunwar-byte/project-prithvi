const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const db = require('../data/database');
const { requireAuth, requireRole, sanitizeUser } = require('../middleware/auth');
const { uploadMiddleware, uploadStorage } = require('../middleware/uploads');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'prithvi-secret-environmental-key-2026';

const upload = multer({
  storage: uploadStorage('evidence'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are permitted!'), false);
  }
});

// Helper: extract authenticated user if Authorization header is present (for hybrid public/scoped GETs)
function getOptionalUser(req) {
  if (req.user) return req.user;
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.substring(7).trim() : null;
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, db.getSigningKey() || JWT_SECRET);
    return db.getById('users', decoded.id) || null;
  } catch (_) {
    return null;
  }
}

// Helper: resolve which school_id applies to this request
function getScopedSchoolId(req) {
  const actor = req.user ? (req.rawUser || db.getById('users', req.user.id) || req.user) : getOptionalUser(req);
  if (actor && (actor.role === 'school' || actor.role === 'teacher')) {
    return actor.school_id || 'sch-001';
  }
  const requested = (req.query && req.query.school_id) || (req.body && req.body.school_id);
  if (requested) return requested;

  // Admin or public caller without explicit school_id: prefer a school that has enrolled students, else first school
  const schools = db.getAll('schools') || [];
  const activeSchoolWithStudents = schools.find(s => db.find('users', u => u.role === 'student' && u.school_id === s.id));
  if (activeSchoolWithStudents) return activeSchoolWithStudents.id;
  return (schools[0] && schools[0].id) || 'sch-001';
}

function getScopedTeams(schoolId) {
  const allTeams = db.getAll('teams') || [];
  const scoped = allTeams.filter(t => t.school_id === schoolId);
  return scoped.length > 0 ? scoped : allTeams;
}

function syncTeamMemberCounts() {
  const teams = db.getAll('teams') || [];
  const studentUsers = db.filter('users', u => u.role === 'student');
  const legacyStudents = db.getAll('students') || [];
  teams.forEach(t => {
    const count = studentUsers.filter(u => u.team_id === t.id).length + legacyStudents.filter(s => s.team_id === t.id).length;
    if (t.members_count !== count) {
      db.update('teams', t.id, { members_count: count });
    }
  });
}

function formatSchoolStudent(s, teams) {
  const t = teams.find(team => team.id === s.team_id) || teams[0];
  return {
    id: s.id,
    name: s.full_name,
    full_name: s.full_name,
    email: s.email,
    email_is_temporary: !!s.email_is_temporary,
    mobile: s.mobile || '',
    parent_contact: s.parent_contact || '',
    address: s.address || s.school_name || 'Balaghat',
    school_id: s.school_id || 'sch-001',
    school_name: s.school_name || 'PM SHRI Kendriya Vidyalaya Balaghat',
    class_name: s.class_name || s.class_grade || 'Class 10',
    class_grade: s.class_grade || s.class_name || 'Class 10',
    section: s.section || 'A',
    roll_no: s.roll_no || s.roll_number || '101',
    roll_number: s.roll_number || s.roll_no || '101',
    student_id_code: s.student_id_code || '',
    team_id: t ? t.id : (s.team_id || 'team-a'),
    team_name: t ? t.name : (s.team_name || 'Team A – Green Guardians'),
    xp: s.xp || 0,
    reward_points: s.reward_points || 0,
    status: s.status || 'active',
    badges: s.badges || []
  };
}

// Guard: prevent unapproved teachers/schools from performing management actions
function checkTeacherApproved(req, res, next) {
  if (req.user.role === 'admin') return next();
  const rawUser = req.rawUser || db.getById('users', req.user.id);
  if (rawUser && (rawUser.status === 'pending_approval' || rawUser.approval_status === 'pending_approval' || rawUser.approval_status === 'pending')) {
    const label = rawUser.role === 'school' ? 'school institution' : 'teacher';
    return res.status(403).json({
      success: false,
      message: `Your ${label} account is pending administrator approval. Management actions will be enabled once approved.`
    });
  }
  next();
}

// GET /api/school/overview
router.get('/overview', (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const schools = db.getAll('schools') || [];
  const activeSchool = schools.find(s => s.id === schoolId) || schools[0] || null;
  const teams = getScopedTeams(schoolId);
  const studentUsers = db.filter('users', u => u.role === 'student' && (!schoolId || u.school_id === schoolId));
  const extraStudents = db.filter('students', s => !schoolId || s.school_id === schoolId);
  const evaluations = db.filter('evaluations', e => !schoolId || e.school_id === schoolId || teams.some(t => t.id === e.team_id));
  const prizes = db.filter('prizes', p => !schoolId || p.school_id === schoolId);

  return res.json({
    success: true,
    school: activeSchool,
    schools,
    teams: teams.map(t => {
      const uMembers = studentUsers.filter(u => u.team_id === t.id).map(u => ({
        id: u.id,
        name: u.full_name,
        school_name: u.school_name,
        class_grade: u.class_grade,
        section: u.section,
        roll_no: u.roll_no,
        team_id: u.team_id
      }));
      const legacyMembers = extraStudents.filter(s => s.team_id === t.id);
      const totalMembers = uMembers.length + legacyMembers.length;
      return {
        ...t,
        members_count: totalMembers || t.members_count || 0,
        members: [...uMembers, ...legacyMembers]
      };
    }),
    total_evaluations: evaluations.length,
    prizes
  });
});

// GET /api/school/profile & PUT /api/school/profile
router.get('/profile', requireAuth, requireRole('teacher', 'school', 'admin'), (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const school = db.getById('schools', schoolId);
  const rawUser = req.rawUser || db.getById('users', req.user.id);
  return res.json({
    success: true,
    school: school || {
      id: schoolId,
      name: rawUser.school_name || rawUser.full_name,
      address: rawUser.address || '',
      city: rawUser.city || 'Balaghat',
      pincode: rawUser.pincode || '481001',
      phone: rawUser.mobile || '',
      email: rawUser.email
    },
    user: sanitizeUser(rawUser)
  });
});

router.put('/profile', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { name, school_name, short_name, school_code, principal_name, address, city, state, pincode, phone, mobile, about, propagate_to_students = true } = req.body;
  const resolvedName = (name || school_name || '').trim();
  const resolvedAddress = address !== undefined ? String(address).trim() : undefined;
  const rawPhone = phone !== undefined ? phone : mobile;
  const cleanPhone = rawPhone !== undefined ? String(rawPhone || '').replace(/\D/g, '') : undefined;

  if (cleanPhone && cleanPhone.length !== 10) {
    return res.status(400).json({ success: false, message: 'Contact number must be 10 digits (or leave blank since contact is optional).' });
  }

  let school = db.getById('schools', schoolId);
  const schUpdates = {};
  if (resolvedName) schUpdates.name = resolvedName;
  if (short_name !== undefined) schUpdates.short_name = String(short_name).trim();
  if (school_code !== undefined) schUpdates.school_code = String(school_code).trim();
  if (principal_name !== undefined) schUpdates.principal_name = String(principal_name).trim();
  if (resolvedAddress !== undefined) schUpdates.address = resolvedAddress;
  if (city !== undefined) schUpdates.city = String(city).trim();
  if (state !== undefined) schUpdates.state = String(state).trim();
  if (pincode !== undefined) schUpdates.pincode = String(pincode).replace(/\D/g, '');
  if (cleanPhone !== undefined) schUpdates.phone = cleanPhone;
  if (about !== undefined) schUpdates.about = String(about).trim();

  if (school) {
    school = db.update('schools', school.id, schUpdates);
  } else {
    school = db.insert('schools', { id: schoolId, name: resolvedName || 'Partner School', city: 'Balaghat', state: 'Madhya Pradesh', status: 'active', ...schUpdates });
  }

  // Sync school user account
  const rawUser = req.rawUser || db.getById('users', req.user.id);
  if (rawUser && (rawUser.role === 'school' || rawUser.role === 'teacher')) {
    const userUpdates = {};
    if (resolvedName) {
      userUpdates.school_name = resolvedName;
      if (rawUser.role === 'school') userUpdates.full_name = resolvedName;
    }
    if (resolvedAddress !== undefined && rawUser.role === 'school') userUpdates.address = resolvedAddress;
    if (city !== undefined) userUpdates.city = String(city).trim();
    if (pincode !== undefined) userUpdates.pincode = String(pincode).replace(/\D/g, '');
    if (cleanPhone !== undefined && rawUser.role === 'school') userUpdates.mobile = cleanPhone;
    if (school_code !== undefined) userUpdates.school_code = String(school_code).trim();
    if (principal_name !== undefined) userUpdates.principal_name = String(principal_name).trim();
    if (Object.keys(userUpdates).length > 0) db.update('users', rawUser.id, userUpdates);
  }

  // Optionally sync school_name & address to enrolled students under this school
  if (propagate_to_students && (resolvedName || resolvedAddress !== undefined)) {
    const stuUpdates = {};
    if (resolvedName) stuUpdates.school_name = resolvedName;
    if (resolvedAddress !== undefined) stuUpdates.address = resolvedAddress;
    const students = db.filter('users', u => u.role === 'student' && u.school_id === schoolId);
    students.forEach(st => db.update('users', st.id, stuUpdates));
  }

  db.audit(req.user.id, req.user.full_name, 'SCHOOL_PROFILE_UPDATED', `Updated school profile for ${school.name}`);
  return res.json({ success: true, message: 'School profile updated successfully.', school });
});

function resolveSchoolMonthYear(schoolId, requestedMonth) {
  if (requestedMonth && String(requestedMonth).trim()) {
    return String(requestedMonth).trim();
  }
  const teams = getScopedTeams(schoolId);
  const teamIds = new Set(teams.map(t => t.id));
  const evals = db.filter('evaluations', e => e.school_id === schoolId || teamIds.has(e.team_id));
  const months = [...new Set(evals.map(e => e.month_year).filter(Boolean))];
  const prizes = db.filter('prizes', p => !schoolId || p.school_id === schoolId);
  // If a school completed November 2026 with an awarded winner and hasn't explicitly switched to December 2026,
  // or only has November 2026 data, surface November 2026 first; schools that started in December 2026 show December 2026.
  if (months.includes('November 2026') && (prizes.some(p => p.month_year === 'November 2026') || !months.includes('December 2026'))) {
    return 'November 2026';
  }
  if (months.includes('December 2026')) return 'December 2026';
  return months[0] || 'December 2026';
}

// GET /api/school/rotation
router.get('/rotation', (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const month_year = resolveSchoolMonthYear(schoolId, req.query.month_year);
  const weeks = [1, 2, 3, 4];
  const teams = getScopedTeams(schoolId);

  const rotationMatrix = weeks.map(week => ({
    week,
    assignments: teams.map(team => ({
      team_id: team.id,
      team_key: team.team_key,
      team_name: team.name,
      assigned_task: db.getAssignedTask(team.team_key, week)
    }))
  }));

  return res.json({
    success: true,
    month_year,
    matrix: rotationMatrix
  });
});

// GET /api/school/evaluations
router.get('/evaluations', (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { team_id, week } = req.query;
  const scopedTeams = getScopedTeams(schoolId);
  const scopedTeamIds = new Set(scopedTeams.map(t => t.id));
  let evals = db.filter('evaluations', e => e.school_id === schoolId || scopedTeamIds.has(e.team_id));

  if (team_id) evals = evals.filter(e => e.team_id === team_id);
  if (week) evals = evals.filter(e => e.week_number === parseInt(week, 10));

  evals.sort((a, b) => (a.week_number - b.week_number) || (new Date(b.created_at) - new Date(a.created_at)));
  return res.json({ success: true, evaluations: evals });
});

// POST /api/school/evaluate (Teacher / School / Admin evaluation entry)
router.post('/evaluate', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, uploadMiddleware(upload.single('evidence_photo')), (req, res) => {
  try {
    const school_id = getScopedSchoolId(req);
    const {
      team_id,
      week_number,
      month_year = 'December 2026',
      score_completion,
      score_impact,
      score_regularity,
      score_participation,
      score_documentation,
      remarks
    } = req.body;

    if (!team_id || !week_number) {
      return res.status(400).json({ success: false, message: 'Team and week number are required.' });
    }

    const team = db.getById('teams', team_id);
    if (!team) return res.status(404).json({ success: false, message: 'Team not found.' });
    if (req.user.role !== 'admin' && team.school_id && team.school_id !== school_id) {
      return res.status(403).json({ success: false, message: 'You can only evaluate teams belonging to your own school.' });
    }

    const weekNum = parseInt(week_number, 10);
    if (weekNum < 1 || weekNum > 4) {
      return res.status(400).json({ success: false, message: 'Week number must be between 1 and 4.' });
    }

    const s_comp = Math.min(30, Math.max(0, parseInt(score_completion || 0, 10)));
    const s_imp = Math.min(30, Math.max(0, parseInt(score_impact || 0, 10)));
    const s_reg = Math.min(15, Math.max(0, parseInt(score_regularity || 0, 10)));
    const s_part = Math.min(15, Math.max(0, parseInt(score_participation || 0, 10)));
    const s_doc = Math.min(10, Math.max(0, parseInt(score_documentation || 0, 10)));
    const totalScore = s_comp + s_imp + s_reg + s_part + s_doc;

    const assignedTask = db.getAssignedTask(team.team_key, weekNum);

    let evidence_photo = '/assets/sample-school-generic.jpg';
    if (req.file) evidence_photo = '/uploads/' + req.file.filename;
    else if (req.body.photo_fallback) evidence_photo = req.body.photo_fallback;

    const existing = db.find('evaluations', e =>
      e.team_id === team.id &&
      e.week_number === weekNum &&
      e.month_year === month_year
    );

    let resultRecord;
    if (existing) {
      resultRecord = db.update('evaluations', existing.id, {
        school_id: team.school_id || school_id,
        score_completion: s_comp,
        score_impact: s_imp,
        score_regularity: s_reg,
        score_participation: s_part,
        score_documentation: s_doc,
        total_score: totalScore,
        remarks: remarks || existing.remarks,
        evidence_photo: req.file ? evidence_photo : existing.evidence_photo,
        verified_by_teacher: req.user.full_name
      });
      db.audit(req.user.id, req.user.full_name, 'SCHOOL_EVALUATION_UPDATED', `Updated Week ${weekNum} for ${team.name}: ${totalScore}/100`);
    } else {
      const newEval = {
        id: `eval-w${weekNum}-${team.team_key.toLowerCase()}-${Date.now().toString().slice(-4)}`,
        school_id: team.school_id || school_id,
        team_id: team.id,
        team_name: team.name,
        week_number: weekNum,
        month_year,
        task_category: assignedTask,
        score_completion: s_comp,
        score_impact: s_imp,
        score_regularity: s_reg,
        score_participation: s_part,
        score_documentation: s_doc,
        total_score: totalScore,
        remarks: remarks || `Evaluated by ${req.user.full_name}.`,
        evidence_photo,
        verified_by_teacher: req.user.full_name,
        created_at: new Date().toISOString()
      };
      resultRecord = db.insert('evaluations', newEval);
      db.audit(req.user.id, req.user.full_name, 'SCHOOL_EVALUATION_SUBMITTED', `Evaluated Week ${weekNum} for ${team.name}: ${totalScore}/100`);
    }

    return res.status(201).json({
      success: true,
      message: `Evaluation submitted successfully for ${team.name} (Week ${weekNum}): Score ${totalScore}/100`,
      evaluation: resultRecord
    });
  } catch (err) {
    console.error('School evaluate error:', err);
    return res.status(500).json({ success: false, message: 'Server error during team evaluation.' });
  }
});

// PUT /api/school/evaluations/:id & DELETE /api/school/evaluations/:id
router.put('/evaluations/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const existing = db.getById('evaluations', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Evaluation not found.' });
  if (req.user.role !== 'admin' && existing.school_id && existing.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'Access denied to another school evaluation.' });
  }

  const s_comp = Math.min(30, Math.max(0, parseInt(req.body.score_completion ?? existing.score_completion, 10)));
  const s_imp = Math.min(30, Math.max(0, parseInt(req.body.score_impact ?? existing.score_impact, 10)));
  const s_reg = Math.min(15, Math.max(0, parseInt(req.body.score_regularity ?? existing.score_regularity, 10)));
  const s_part = Math.min(15, Math.max(0, parseInt(req.body.score_participation ?? existing.score_participation, 10)));
  const s_doc = Math.min(10, Math.max(0, parseInt(req.body.score_documentation ?? existing.score_documentation, 10)));

  const updated = db.update('evaluations', existing.id, {
    score_completion: s_comp,
    score_impact: s_imp,
    score_regularity: s_reg,
    score_participation: s_part,
    score_documentation: s_doc,
    total_score: s_comp + s_imp + s_reg + s_part + s_doc,
    remarks: req.body.remarks !== undefined ? req.body.remarks : existing.remarks,
    verified_by_teacher: req.user.full_name
  });

  db.audit(req.user.id, req.user.full_name, 'SCHOOL_EVALUATION_EDITED', `Edited evaluation ${existing.id}`);
  return res.json({ success: true, message: 'Evaluation updated successfully.', evaluation: updated });
});

router.delete('/evaluations/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const existing = db.getById('evaluations', req.params.id);
  if (!existing) return res.status(404).json({ success: false, message: 'Evaluation not found.' });
  if (req.user.role !== 'admin' && existing.school_id && existing.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'Access denied.' });
  }
  db.delete('evaluations', existing.id);
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_EVALUATION_DELETED', `Deleted evaluation ${existing.id}`);
  return res.json({ success: true, message: 'Evaluation deleted successfully.' });
});

// GET /api/school/monthly-standings
router.get('/monthly-standings', (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const teams = getScopedTeams(schoolId);
  const teamIds = new Set(teams.map(t => t.id));
  const allSchoolEvals = db.filter('evaluations', e => e.school_id === schoolId || teamIds.has(e.team_id));
  const availableMonthsSet = new Set(allSchoolEvals.map(e => e.month_year).filter(Boolean));
  if (availableMonthsSet.size === 0) availableMonthsSet.add('December 2026');
  const monthOrder = ['December 2026', 'November 2026', 'October 2026'];
  const available_months = Array.from(availableMonthsSet).sort((a, b) => {
    const ia = monthOrder.indexOf(a);
    const ib = monthOrder.indexOf(b);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });

  const month_year = resolveSchoolMonthYear(schoolId, req.query.month_year);
  const evaluations = allSchoolEvals.filter(e => e.month_year === month_year);
  const schoolPrizes = db.filter('prizes', p => !schoolId || p.school_id === schoolId);
  const monthPrize = schoolPrizes.find(p => p.month_year === month_year) || schoolPrizes[0] || null;

  const standings = teams.map(team => {
    const teamEvals = evaluations.filter(e => e.team_id === team.id);
    const weekScores = { 1: 0, 2: 0, 3: 0, 4: 0 };
    let cumulativeScore = 0;
    let totalImpactScore = 0;
    let totalCompletionScore = 0;

    teamEvals.forEach(e => {
      weekScores[e.week_number] = e.total_score;
      cumulativeScore += e.total_score;
      totalImpactScore += (e.score_impact || 0);
      totalCompletionScore += (e.score_completion || 0);
    });

    return {
      team_id: team.id,
      team_key: team.team_key,
      team_name: team.name,
      leader_name: team.leader_name,
      members_count: db.filter('users', u => u.role === 'student' && u.team_id === team.id).length || team.members_count || 0,
      theme_color: team.theme_color,
      week_scores: weekScores,
      evaluations_count: teamEvals.length,
      cumulative_score: cumulativeScore,
      total_impact_score: totalImpactScore,
      total_completion_score: totalCompletionScore
    };
  });

  standings.sort((a, b) => {
    if (b.cumulative_score !== a.cumulative_score) return b.cumulative_score - a.cumulative_score;
    if (b.total_impact_score !== a.total_impact_score) return b.total_impact_score - a.total_impact_score;
    return b.total_completion_score - a.total_completion_score;
  });

  const rankedStandings = standings.map((item, idx) => ({ rank: idx + 1, ...item }));
  return res.json({
    success: true,
    school_id: schoolId,
    month_year,
    available_months,
    prize: monthPrize,
    prizes: schoolPrizes,
    standings: rankedStandings,
    current_champion: rankedStandings[0] || null,
    max_possible_score: 400
  });
});

// TEAM / GROUP MANAGEMENT FOR SCHOOL DASHBOARD
router.get('/teams', requireAuth, requireRole('teacher', 'school', 'admin'), (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const teams = getScopedTeams(schoolId).map(t => ({
    ...t,
    members_count: db.filter('users', u => u.role === 'student' && u.team_id === t.id).length || t.members_count || 0
  }));
  return res.json({ success: true, teams, school_id: schoolId });
});

router.post('/teams', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { name, team_key, leader_name = 'To be assigned', theme_color = '#10b981' } = req.body;
  if (!name || !team_key) {
    return res.status(400).json({ success: false, message: 'Team name and key are required.' });
  }
  const cleanKey = String(team_key).trim().toUpperCase().slice(0, 3);
  const team = db.insert('teams', {
    id: `team-${schoolId.replace('sch-', '')}-${cleanKey.toLowerCase()}-${Date.now().toString().slice(-3)}`,
    school_id: schoolId,
    team_key: cleanKey,
    name: String(name).trim(),
    leader_name: String(leader_name || 'To be assigned').trim(),
    members_count: 0,
    theme_color: theme_color || '#10b981'
  });
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_TEAM_CREATED', `Created team ${team.name} for ${schoolId}`);
  return res.status(201).json({ success: true, message: 'Team created successfully.', team });
});

router.put('/teams/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const team = db.getById('teams', req.params.id);
  if (!team) return res.status(404).json({ success: false, message: 'Team not found.' });
  if (req.user.role !== 'admin' && team.school_id && team.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'You can only edit teams belonging to your school.' });
  }

  const updates = {};
  if (req.body.name) updates.name = String(req.body.name).trim();
  if (req.body.leader_name !== undefined) updates.leader_name = String(req.body.leader_name || 'To be assigned').trim();
  if (req.body.theme_color) updates.theme_color = String(req.body.theme_color).trim();
  if (req.body.team_key) updates.team_key = String(req.body.team_key).trim().toUpperCase().slice(0, 3);

  const updated = db.update('teams', team.id, updates);

  if (updates.name) {
    db.filter('users', u => u.role === 'student' && u.team_id === team.id).forEach(st => {
      db.update('users', st.id, { team_name: updates.name });
    });
  }

  db.audit(req.user.id, req.user.full_name, 'SCHOOL_TEAM_UPDATED', `Updated team ${updated.name}`);
  return res.json({ success: true, message: 'Team updated successfully.', team: updated });
});

router.delete('/teams/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const team = db.getById('teams', req.params.id);
  if (!team) return res.status(404).json({ success: false, message: 'Team not found.' });
  if (req.user.role !== 'admin' && team.school_id && team.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'You can only delete teams belonging to your school.' });
  }
  const hasMembers = db.find('users', u => u.role === 'student' && u.team_id === team.id);
  if (hasMembers) {
    return res.status(400).json({ success: false, message: 'Reassign students out of this team before deleting it.' });
  }
  db.delete('teams', team.id);
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_TEAM_DELETED', `Deleted team ${team.name}`);
  return res.json({ success: true, message: 'Team deleted successfully.' });
});

// POST /api/school/prizes
router.post('/prizes', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { month_year, winning_team_id, total_score, prize_description } = req.body;
  if (!month_year || !winning_team_id || !prize_description) {
    return res.status(400).json({ success: false, message: 'Month, winning team, and prize description are required.' });
  }

  const team = db.getById('teams', winning_team_id);
  if (!team) return res.status(404).json({ success: false, message: 'Winning team not found.' });

  const newPrize = {
    id: 'prz-' + Date.now().toString().slice(-6),
    school_id: team.school_id || schoolId,
    month_year,
    winning_team_id,
    winning_team_name: team.name,
    total_score: parseInt(total_score || 0, 10),
    prize_description: prize_description.trim(),
    awarded_at: new Date().toISOString()
  };

  db.insert('prizes', newPrize);
  db.audit(req.user.id, req.user.full_name, 'PRIZE_RECORDED', `Recorded monthly prize for ${team.name}: ${prize_description}`);
  return res.status(201).json({ success: true, message: 'Prize record saved successfully.', prize: newPrize });
});

// STUDENT MANAGEMENT FOR SCHOOL / TEACHER DASHBOARD (Create, Edit, Remove)
// POST /api/school/students (Enroll full student account — contact & email optional)
router.post('/students', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  try {
    const schoolId = getScopedSchoolId(req);
    const school = db.getById('schools', schoolId);
    const teams = getScopedTeams(schoolId);
    const {
      name, full_name, email, mobile = '', parent_contact = '',
      class_grade = '9th', class_name, section = 'Vyas',
      roll_no, roll_number, team_id, address, password
    } = req.body;

    const studentName = (full_name || name || '').trim();
    const resolvedRoll = String(roll_no || roll_number || '').trim();
    if (!studentName) {
      return res.status(400).json({ success: false, message: 'Student full name is required.' });
    }

    let resolvedEmail = String(email || '').replace(/\s+/g, '').toLowerCase();
    let emailIsTemporary = false;
    if (!resolvedEmail) {
      const slug = studentName.toLowerCase().replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '') || 'student';
      const suffix = resolvedRoll || Date.now().toString().slice(-4);
      resolvedEmail = `${slug}.${suffix}@prithvi.temp`;
      if (db.find('users', u => (u.email || '').toLowerCase() === resolvedEmail)) {
        resolvedEmail = `${slug}.${suffix}.${Date.now().toString().slice(-3)}@prithvi.temp`;
      }
      emailIsTemporary = true;
    } else if (db.find('users', u => (u.email || '').toLowerCase() === resolvedEmail)) {
      return res.status(409).json({ success: false, message: 'An account with this email address already exists.' });
    }

    const cleanMobile = String(mobile || '').replace(/\D/g, '');
    if (cleanMobile) {
      if (cleanMobile.length !== 10) {
        return res.status(400).json({ success: false, message: 'Contact number must be 10 digits (or leave blank since contact is optional).' });
      }
      if (db.find('users', u => u.mobile && u.mobile.replace(/\D/g, '').slice(-10) === cleanMobile)) {
        return res.status(409).json({ success: false, message: 'This mobile number is already registered with another account.' });
      }
    }

    const cleanParent = String(parent_contact || '').replace(/\D/g, '');
    const assignedTeam = teams.find(t => t.id === team_id) || teams[0] || { id: 'team-a', name: 'Team A – Green Guardians' };
    const rawPassword = (password && String(password).trim()) || (resolvedRoll ? `vyas${resolvedRoll}` : `student${Date.now().toString().slice(-4)}`);
    const password_hash = bcrypt.hashSync(rawPassword, 10);
    const resolvedClass = (class_name || class_grade || '9th').trim();
    const resolvedSchoolName = (school && school.name) || req.user.school_name || 'Maharishi Vidya Mandir Balaghat';

    const created = db.insert('users', {
      id: 'usr-stu-' + Date.now().toString().slice(-6),
      role: 'student',
      full_name: studentName,
      email: resolvedEmail,
      email_is_temporary: emailIsTemporary,
      mobile: cleanMobile,
      parent_contact: cleanParent,
      password_hash,
      school_id: schoolId,
      school_name: resolvedSchoolName,
      address: (address || (school && school.address) || resolvedSchoolName).trim(),
      city: (school && school.city) || 'Balaghat',
      pincode: (school && school.pincode) || '481001',
      class_grade: resolvedClass,
      class_name: resolvedClass,
      section: String(section || 'Vyas').trim(),
      roll_no: resolvedRoll,
      roll_number: resolvedRoll,
      student_id_code: resolvedRoll ? `SCH-${resolvedRoll}` : '',
      team_id: assignedTeam.id,
      team_name: assignedTeam.name,
      reward_points: 0,
      xp: 10,
      badges: ['New Earth Cadet'],
      status: 'active',
      approval_status: 'approved',
      verified: true,
      must_change_password: false
    });

    syncTeamMemberCounts();
    db.audit(req.user.id, req.user.full_name, 'SCHOOL_STUDENT_ENROLLED', `Enrolled student ${studentName} (${resolvedSchoolName})`);
    return res.status(201).json({
      success: true,
      message: `Student ${studentName} enrolled successfully!`,
      student: formatSchoolStudent(created, teams)
    });
  } catch (err) {
    console.error('Enroll student error:', err);
    return res.status(500).json({ success: false, message: 'Server error while enrolling student.' });
  }
});

// PUT /api/school/students/:id (School/Teacher edits enrolled student)
router.put('/students/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const teams = getScopedTeams(schoolId);
  const student = db.getById('users', req.params.id);
  if (!student || student.role !== 'student') {
    return res.status(404).json({ success: false, message: 'Student account not found.' });
  }
  if (req.user.role !== 'admin' && student.school_id && student.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'You can only edit students enrolled in your own school.' });
  }

  const updates = {};
  const nextName = req.body.full_name ?? req.body.name;
  if (nextName !== undefined && String(nextName).trim()) updates.full_name = String(nextName).trim();

  if (req.body.email !== undefined) {
    const cleanEmail = String(req.body.email || '').replace(/\s+/g, '').toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }
    const dupEmail = db.find('users', u => u.id !== student.id && (u.email || '').toLowerCase() === cleanEmail);
    if (dupEmail) {
      return res.status(409).json({ success: false, message: 'This email address is already used by another user.' });
    }
    updates.email = cleanEmail;
    updates.email_is_temporary = cleanEmail.endsWith('@prithvi.temp');
  }

  if (req.body.mobile !== undefined) {
    const cleanMob = String(req.body.mobile || '').replace(/\D/g, '');
    if (cleanMob) {
      if (cleanMob.length !== 10) {
        return res.status(400).json({ success: false, message: 'Contact number must be 10 digits (or leave blank).' });
      }
      const dupMob = db.find('users', u => u.id !== student.id && u.mobile && u.mobile.replace(/\D/g, '').slice(-10) === cleanMob);
      if (dupMob) {
        return res.status(409).json({ success: false, message: 'This mobile number is already linked to another user.' });
      }
    }
    updates.mobile = cleanMob;
  }

  if (req.body.parent_contact !== undefined) {
    updates.parent_contact = String(req.body.parent_contact || '').replace(/\D/g, '');
  }
  if (req.body.class_grade !== undefined || req.body.class_name !== undefined) {
    const cls = String(req.body.class_name || req.body.class_grade || '').trim();
    if (cls) { updates.class_grade = cls; updates.class_name = cls; }
  }
  if (req.body.section !== undefined) updates.section = String(req.body.section || '').trim();
  if (req.body.roll_no !== undefined || req.body.roll_number !== undefined) {
    const rn = String(req.body.roll_no ?? req.body.roll_number ?? '').trim();
    updates.roll_no = rn;
    updates.roll_number = rn;
  }
  if (req.body.address !== undefined) updates.address = String(req.body.address || '').trim();
  if (req.body.status !== undefined && ['active', 'suspended'].includes(req.body.status)) {
    updates.status = req.body.status;
  }
  if (req.body.team_id) {
    const newTeam = db.getById('teams', req.body.team_id);
    if (!newTeam) return res.status(404).json({ success: false, message: 'Selected team not found.' });
    if (req.user.role !== 'admin' && newTeam.school_id && newTeam.school_id !== schoolId) {
      return res.status(403).json({ success: false, message: 'Selected team does not belong to your school.' });
    }
    updates.team_id = newTeam.id;
    updates.team_name = newTeam.name;
  }
  if (req.body.password && String(req.body.password).trim().length >= 6) {
    updates.password_hash = bcrypt.hashSync(String(req.body.password).trim(), 10);
  }

  const updated = db.update('users', student.id, updates);
  syncTeamMemberCounts();
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_STUDENT_UPDATED', `Updated student ${updated.full_name}`);
  return res.json({
    success: true,
    message: `Student ${updated.full_name} updated successfully.`,
    student: formatSchoolStudent(updated, teams)
  });
});

// DELETE /api/school/students/:id (Remove student enrolled under this school)
router.delete('/students/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const student = db.getById('users', req.params.id);
  if (!student || student.role !== 'student') {
    return res.status(404).json({ success: false, message: 'Student account not found.' });
  }
  if (req.user.role !== 'admin' && student.school_id && student.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'You can only remove students enrolled in your own school.' });
  }

  db.delete('users', student.id);
  db.deleteWhere('notifications', n => n.user_id === student.id);
  syncTeamMemberCounts();
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_STUDENT_DELETED', `Removed student ${student.full_name} (${student.email})`);
  return res.json({ success: true, message: `Student ${student.full_name} removed successfully.` });
});

// GET /api/school/student-submissions
router.get('/student-submissions', requireAuth, requireRole('teacher', 'school', 'admin'), (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { team_id, week } = req.query;
  let activities = db.getAll('student_activities');
  if (req.user.role !== 'admin') {
    activities = activities.filter(a => !a.school_id || a.school_id === schoolId);
  }
  if (team_id) activities = activities.filter(a => a.team_id === team_id);
  if (week) activities = activities.filter(a => a.week_number === parseInt(week, 10));
  activities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, activities, submissions: activities });
});

// POST /api/school/verify-activity/:id
router.post('/verify-activity/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { feedback, status = 'Verified', teacher_remarks } = req.body;
  const activity = db.getById('student_activities', req.params.id);
  if (!activity) return res.status(404).json({ success: false, message: 'Activity not found.' });
  if (req.user.role !== 'admin' && activity.school_id && activity.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'Access denied.' });
  }

  const finalFeedback = teacher_remarks || feedback || 'Activity inspected and verified by school coordinator.';
  const finalStatus = (status === 'verified_by_teacher' || status === 'Verified') ? 'Verified' : status;

  const updated = db.update('student_activities', activity.id, {
    status: finalStatus,
    teacher_remarks: finalFeedback,
    teacher_feedback: finalFeedback,
    verified_by: req.user.full_name
  });

  const studentUser = db.getById('users', activity.student_id);
  if (studentUser && finalStatus === 'Verified') {
    db.update('users', studentUser.id, { xp: (studentUser.xp || 0) + 20 });
    db.insert('xp_transactions', {
      user_id: studentUser.id,
      request_id: null,
      xp: 20,
      reason: `School verification bonus for ${activity.title}`
    });
    db.addNotification(
      studentUser.id,
      'Activity Verified! 🌟',
      `Your submission "${activity.title}" was verified by ${req.user.full_name}. +20 XP credited! Feedback: ${updated.teacher_feedback}`,
      'school_activity'
    );
  }

  db.audit(req.user.id, req.user.full_name, 'STUDENT_ACTIVITY_VERIFIED', `Verified ${activity.id} for student ${activity.student_name}`);
  return res.json({ success: true, message: 'Student activity verified successfully.', activity: updated });
});

// GET /api/school/students-list & /students-roster
const handleStudentsList = (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { team_id, q } = req.query;
  const teams = getScopedTeams(schoolId);
  let studentUsers = db.filter('users', u => u.role === 'student');
  if (req.user.role !== 'admin' || req.query.school_id) {
    studentUsers = studentUsers.filter(u => u.school_id === schoolId);
  }
  if (team_id && team_id !== 'all') {
    studentUsers = studentUsers.filter(u => u.team_id === team_id);
  }
  if (q) {
    const query = String(q).toLowerCase().trim();
    studentUsers = studentUsers.filter(s =>
      (s.full_name || '').toLowerCase().includes(query) ||
      (s.roll_no || '').toLowerCase().includes(query) ||
      (s.email || '').toLowerCase().includes(query) ||
      (s.mobile || '').includes(query)
    );
  }

  const combined = studentUsers.map(s => formatSchoolStudent(s, teams));
  return res.json({ success: true, school_id: schoolId, students: combined, teams });
};

router.get('/students-list', requireAuth, requireRole('teacher', 'school', 'admin'), handleStudentsList);
router.get('/students-roster', requireAuth, requireRole('teacher', 'school', 'admin'), handleStudentsList);

// ANNOUNCEMENTS CRUD FOR SCHOOL / TEACHER
router.get('/announcements', requireAuth, requireRole('teacher', 'school', 'admin'), (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const anns = (db.getAll('announcements') || [])
    .filter(a => req.user.role === 'admin' || !a.school_id || a.school_id === schoolId)
    .sort((a, b) => new Date(b.created_at || b.date) - new Date(a.created_at || a.date));
  return res.json({ success: true, announcements: anns });
});

router.post('/announcements', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const { title, message, target_role = 'student' } = req.body;
  if (!title || !message) {
    return res.status(400).json({ success: false, message: 'Title and message are required.' });
  }

  const school = db.getById('schools', schoolId);
  const newAnn = {
    id: 'ann-' + Date.now().toString().slice(-6),
    school_id: schoolId,
    school_name: (school && school.name) || req.user.school_name || 'Partner School',
    title: title.trim(),
    body: message.trim(),
    message: message.trim(),
    date: new Date().toISOString().split('T')[0],
    target_role: ['all', 'student', 'parent'].includes(target_role) ? target_role : 'student',
    created_by: req.user.full_name,
    author: req.user.full_name,
    created_at: new Date().toISOString()
  };

  db.insert('announcements', newAnn);
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_ANNOUNCEMENT_POSTED', `Posted announcement "${title}"`);
  return res.status(201).json({ success: true, message: 'Announcement posted.', announcement: newAnn });
});

router.put('/announcements/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const ann = db.getById('announcements', req.params.id);
  if (!ann) return res.status(404).json({ success: false, message: 'Announcement not found.' });
  if (req.user.role !== 'admin' && ann.school_id && ann.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'You can only edit announcements created by your own school.' });
  }
  const updates = {};
  if (req.body.title) updates.title = String(req.body.title).trim();
  if (req.body.message !== undefined) {
    updates.message = String(req.body.message).trim();
    updates.body = updates.message;
  }
  if (req.body.target_role) updates.target_role = req.body.target_role;
  const updated = db.update('announcements', ann.id, updates);
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_ANNOUNCEMENT_UPDATED', `Updated announcement ${ann.id}`);
  return res.json({ success: true, message: 'Announcement updated.', announcement: updated });
});

router.delete('/announcements/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const schoolId = getScopedSchoolId(req);
  const ann = db.getById('announcements', req.params.id);
  if (!ann) return res.status(404).json({ success: false, message: 'Announcement not found.' });
  if (req.user.role !== 'admin' && ann.school_id && ann.school_id !== schoolId) {
    return res.status(403).json({ success: false, message: 'You can only delete announcements belonging to your own school.' });
  }
  db.delete('announcements', ann.id);
  db.deleteWhere('notifications', n => n.related_id === ann.id);
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_ANNOUNCEMENT_DELETED', `Deleted announcement ${ann.id}`);
  return res.json({ success: true, message: 'Announcement deleted successfully.' });
});

module.exports = router;
