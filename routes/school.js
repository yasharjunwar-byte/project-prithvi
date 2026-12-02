const express = require('express');
const multer = require('multer');
const db = require('../data/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadMiddleware, uploadStorage } = require('../middleware/uploads');

const router = express.Router();

const upload = multer({
  storage: uploadStorage('evidence'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are permitted!'), false);
  }
});

// GET /api/school/overview
router.get('/overview', (req, res) => {
  const schools = db.getAll('schools');
  const teams = db.getAll('teams');
  const studentUsers = db.filter('users', u => u.role === 'student');
  const extraStudents = db.getAll('students');
  const evaluations = db.getAll('evaluations');
  const prizes = db.getAll('prizes');

  return res.json({
    success: true,
    school: schools[0] || null,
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

// GET /api/school/rotation
router.get('/rotation', (req, res) => {
  const weeks = [1, 2, 3, 4];
  const teams = db.getAll('teams');

  const rotationMatrix = weeks.map(week => {
    return {
      week,
      assignments: teams.map(team => ({
        team_id: team.id,
        team_key: team.team_key,
        team_name: team.name,
        assigned_task: db.getAssignedTask(team.team_key, week)
      }))
    };
  });

  return res.json({
    success: true,
    month_year: 'November 2026',
    matrix: rotationMatrix
  });
});

// GET /api/school/evaluations
router.get('/evaluations', (req, res) => {
  const { team_id, week } = req.query;
  let evals = db.getAll('evaluations');

  if (team_id) {
    evals = evals.filter(e => e.team_id === team_id);
  }
  if (week) {
    evals = evals.filter(e => e.week_number === parseInt(week, 10));
  }

  evals.sort((a, b) => (a.week_number - b.week_number) || (new Date(b.created_at) - new Date(a.created_at)));
  return res.json({ success: true, evaluations: evals });
});

// Guard: prevent unapproved teachers from performing educator actions
function checkTeacherApproved(req, res, next) {
  if (req.user.role === 'admin') return next();
  const rawUser = req.rawUser || db.getById('users', req.user.id);
  if (rawUser && (rawUser.status === 'pending_approval' || rawUser.approval_status === 'pending_approval' || rawUser.approval_status === 'pending')) {
    return res.status(403).json({
      success: false,
      message: 'Your teacher account is pending administrator approval. Management actions will be enabled once approved.'
    });
  }
  next();
}

// POST /api/school/evaluate (Teacher / Admin evaluation entry)
router.post('/evaluate', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, uploadMiddleware(upload.single('evidence_photo')), (req, res) => {
  try {
    const {
      school_id = 'sch-001',
      team_id,
      week_number,
      month_year = 'November 2026',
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

    const weekNum = parseInt(week_number, 10);
    if (weekNum < 1 || weekNum > 4) {
      return res.status(400).json({ success: false, message: 'Week number must be between 1 and 4.' });
    }

    // Parse scores according to the 5 evaluation criteria:
    // 1. Task Completion - max 30
    // 2. Environmental Impact - max 30
    // 3. Regularity and Consistency - max 15
    // 4. Student Participation - max 15
    // 5. Documentation and Evidence - max 10
    const s_comp = Math.min(30, Math.max(0, parseInt(score_completion || 0, 10)));
    const s_imp = Math.min(30, Math.max(0, parseInt(score_impact || 0, 10)));
    const s_reg = Math.min(15, Math.max(0, parseInt(score_regularity || 0, 10)));
    const s_part = Math.min(15, Math.max(0, parseInt(score_participation || 0, 10)));
    const s_doc = Math.min(10, Math.max(0, parseInt(score_documentation || 0, 10)));

    const totalScore = s_comp + s_imp + s_reg + s_part + s_doc; // Max 100

    // Assigned task for this team & week
    const assignedTask = db.getAssignedTask(team.team_key, weekNum);

    // Evidence photo
    let evidence_photo = '/assets/sample-school-generic.jpg';
    if (req.file) {
      evidence_photo = '/uploads/' + req.file.filename;
    } else if (req.body.photo_fallback) {
      evidence_photo = req.body.photo_fallback;
    }

    // Check if evaluation already exists for this team, week, and month
    const existing = db.find('evaluations', e =>
      e.team_id === team.id &&
      e.week_number === weekNum &&
      e.month_year === month_year
    );

    let resultRecord;
    if (existing) {
      resultRecord = db.update('evaluations', existing.id, {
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
        school_id,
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

// GET /api/school/monthly-standings
// Cumulative score calculation with exact tie-breaking logic
router.get('/monthly-standings', (req, res) => {
  const { month_year = 'November 2026' } = req.query;
  const teams = db.getAll('teams');
  const evaluations = db.filter('evaluations', e => e.month_year === month_year);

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
      cumulative_score: cumulativeScore, // Max 400
      total_impact_score: totalImpactScore,
      total_completion_score: totalCompletionScore
    };
  });

  // Tie-Breaking Rules (Requirements Section 12):
  // 1. Cumulative score (max 400)
  // 2. Highest environmental impact score
  // 3. Highest task completion score
  standings.sort((a, b) => {
    if (b.cumulative_score !== a.cumulative_score) {
      return b.cumulative_score - a.cumulative_score;
    }
    if (b.total_impact_score !== a.total_impact_score) {
      return b.total_impact_score - a.total_impact_score;
    }
    return b.total_completion_score - a.total_completion_score;
  });

  const rankedStandings = standings.map((item, idx) => ({
    rank: idx + 1,
    ...item
  }));

  const winner = rankedStandings[0] || null;

  return res.json({
    success: true,
    month_year,
    standings: rankedStandings,
    current_champion: winner,
    max_possible_score: 400
  });
});

// POST /api/school/prizes (Admin / Teacher record prizes)
router.post('/prizes', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const { month_year, winning_team_id, total_score, prize_description } = req.body;
  if (!month_year || !winning_team_id || !prize_description) {
    return res.status(400).json({ success: false, message: 'Month, winning team, and prize description are required.' });
  }

  const team = db.getById('teams', winning_team_id);
  if (!team) return res.status(404).json({ success: false, message: 'Winning team not found.' });

  const newPrize = {
    id: 'prz-' + Date.now().toString().slice(-6),
    school_id: 'sch-001',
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

// POST /api/school/students (Add student member)
router.post('/students', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const { team_id, name, class_grade, roll_no } = req.body;
  if (!team_id || !name || !class_grade) {
    return res.status(400).json({ success: false, message: 'Team ID, student name, and class/grade are required.' });
  }

  const newStudent = {
    school_id: 'sch-001',
    team_id,
    name: name.trim(),
    class_grade: class_grade.trim(),
    roll_no: (roll_no || '').trim()
  };

  const created = db.insert('students', newStudent);
  return res.status(201).json({ success: true, message: 'Student added to team.', student: created });
});

// GET /api/school/student-submissions (Teacher reviews student before/after activities)
router.get('/student-submissions', requireAuth, requireRole('teacher', 'school', 'admin'), (req, res) => {
  const { team_id, week } = req.query;
  let activities = db.getAll('student_activities');
  if (team_id) {
    activities = activities.filter(a => a.team_id === team_id);
  }
  if (week) {
    activities = activities.filter(a => a.week_number === parseInt(week, 10));
  }
  activities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, activities, submissions: activities });
});

// POST /api/school/verify-activity/:id (Teacher verifies student activity)
router.post('/verify-activity/:id', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const { feedback, status = 'Verified', teacher_remarks } = req.body;
  const activity = db.getById('student_activities', req.params.id);
  if (!activity) return res.status(404).json({ success: false, message: 'Activity not found.' });

  const finalFeedback = teacher_remarks || feedback || 'Activity inspected and verified by teacher coordinator.';
  const finalStatus = (status === 'verified_by_teacher' || status === 'Verified') ? 'Verified' : status;

  const updated = db.update('student_activities', activity.id, {
    status: finalStatus,
    teacher_remarks: finalFeedback,
    teacher_feedback: finalFeedback,
    verified_by: req.user.full_name
  });

  // Credit student bonus XP upon teacher verification
  const studentUser = db.getById('users', activity.student_id);
  if (studentUser) {
    db.update('users', studentUser.id, {
      xp: (studentUser.xp || 0) + 20
    });
    db.insert('xp_transactions', {
      user_id: studentUser.id,
      request_id: null,
      xp: 20,
      reason: `Teacher verification bonus for ${activity.title}`
    });
    db.addNotification(
      studentUser.id,
      'Activity Verified by Teacher! 🌟',
      `Your submission "${activity.title}" was verified by ${req.user.full_name}. +20 XP credited! Feedback: ${updated.teacher_feedback}`,
      'school_activity'
    );
  }

  db.audit(req.user.id, req.user.full_name, 'STUDENT_ACTIVITY_VERIFIED', `Verified ${activity.id} for student ${activity.student_name}`);

  return res.json({ success: true, message: 'Student activity verified successfully.', activity: updated });
});

// GET /api/school/students-list & /students-roster
const handleStudentsList = (req, res) => {
  const studentUsers = db.filter('users', u => u.role === 'student');
  const baseStudents = db.getAll('students');
  const teams = db.getAll('teams');

  const combined = studentUsers.map(s => {
    const t = teams.find(team => team.id === s.team_id) || teams[0];
    return {
      id: s.id,
      name: s.full_name,
      full_name: s.full_name,
      email: s.email,
      mobile: s.mobile,
      school_name: s.school_name || 'PM SHRI Kendriya Vidyalaya Balaghat',
      address: s.address || 'Balaghat',
      class_name: s.class_name || s.class_grade || 'Class 10',
      class_grade: s.class_grade || 'Class 10',
      section: s.section || 'A',
      roll_no: s.roll_no || s.roll_number || '101',
      roll_number: s.roll_number || s.roll_no || '101',
      student_id_code: s.student_id_code || '',
      team_id: t ? t.id : 'team-a',
      team_name: t ? t.name : 'Team A – Green Guardians',
      xp: s.xp || 0,
      badges: s.badges || []
    };
  });

  return res.json({ success: true, students: combined, teams });
};

router.get('/students-list', requireAuth, requireRole('teacher', 'school', 'admin'), handleStudentsList);
router.get('/students-roster', requireAuth, requireRole('teacher', 'school', 'admin'), handleStudentsList);

// POST /api/school/announcements
router.post('/announcements', requireAuth, requireRole('teacher', 'school', 'admin'), checkTeacherApproved, (req, res) => {
  const { title, message } = req.body;
  if (!title || !message) {
    return res.status(400).json({ success: false, message: 'Title and message are required.' });
  }

  const newAnn = {
    id: 'ann-' + Date.now().toString().slice(-6),
    title: title.trim(),
    body: message.trim(),
    message: message.trim(),
    date: new Date().toISOString().split('T')[0],
    target_role: 'student',
    created_by: req.user.full_name,
    author: req.user.full_name,
    created_at: new Date().toISOString()
  };

  db.insert('announcements', newAnn);
  db.audit(req.user.id, req.user.full_name, 'SCHOOL_ANNOUNCEMENT_POSTED', `Posted announcement "${title}"`);

  return res.status(201).json({ success: true, message: 'Announcement posted.', announcement: newAnn });
});

module.exports = router;
