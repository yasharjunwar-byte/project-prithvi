const express = require('express');
const multer = require('multer');
const db = require('../data/database');
const { requireAuth, requireRole } = require('../middleware/auth');
const { uploadMiddleware, uploadStorage } = require('../middleware/uploads');

const router = express.Router();

const upload = multer({
  storage: uploadStorage('activity'),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) cb(null, true);
    else cb(new Error('Only image files are permitted!'), false);
  }
});

// All routes here require student or admin role
router.use(requireAuth, requireRole('student', 'admin'));

// GET /api/student/dashboard
router.get('/dashboard', (req, res) => {
  const user = db.getById('users', req.user.id);
  if (!user) return res.status(404).json({ success: false, message: 'Student account not found.' });

  // Assigned team (scoped to student's school when available, with safe fallback)
  const allRawTeams = db.getAll('teams') || [];
  const schoolTeams = user.school_id ? allRawTeams.filter(t => t.school_id === user.school_id) : [];
  const teams = schoolTeams.length > 0 ? schoolTeams : allRawTeams;
  const team = teams.find(t => t.id === user.team_id) || allRawTeams.find(t => t.id === user.team_id) || teams[0] || {
    id: 'team-a',
    team_key: 'A',
    name: 'Team A – Green Guardians',
    leader_name: 'To be assigned',
    theme_color: '#10b981'
  };
  const teamKey = team.team_key || 'A';

  // Current week, active evaluation month & assigned task
  const teamIds = new Set(teams.map(t => t.id));
  const schoolEvals = db.filter('evaluations', e => e.school_id === user.school_id || teamIds.has(e.team_id));
  const hasDecEvals = schoolEvals.some(e => e.month_year === 'December 2026');
  const hasNovEvals = schoolEvals.some(e => e.month_year === 'November 2026');
  const activeMonth = hasDecEvals ? 'December 2026' : (hasNovEvals ? 'November 2026' : 'December 2026');
  const currentWeek = activeMonth === 'December 2026' ? 1 : 4;
  const assignedTask = db.getAssignedTask(teamKey, currentWeek);

  // Task instructions mapping
  const taskInstructions = {
    'Task 1: Plantation and Watering': 'Inspect your assigned campus zone, plant native saplings with guards, aerate soil, and ensure regular watering.',
    'Task 2: Dust Control': 'Conduct supervised damp mopping of corridors, identify unpaved dusty patches, and coordinate safe leaf-mulch or watering.',
    'Task 3: Proper Garbage Disposal': 'Audit classroom & canteen bins, ensure dry/wet segregation, and redirect organic matter to compost bins.',
    'Task 4: Smoke and Burning Prevention': 'Patrol school perimeter for open leaf burning, redirect dry garden waste to compost trenches, and spread awareness.'
  };

  // Student's activities
  const allActivities = db.getAll('student_activities');
  const myActivities = allActivities.filter(a => a.student_id === user.id);
  myActivities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  // Team weekly evaluations & monthly standings
  const evaluations = db.filter('evaluations', e => e.team_id === team.id && e.month_year === activeMonth);
  const currentWeekEval = evaluations.find(e => e.week_number === currentWeek);
  const teamScore = evaluations.reduce((sum, e) => sum + (e.total_score || 0), 0);

  // Standings
  const allTeams = teams.map(t => {
    const tEvals = db.filter('evaluations', e => e.team_id === t.id && e.month_year === activeMonth);
    const score = tEvals.reduce((sum, e) => sum + (e.total_score || 0), 0);
    return { id: t.id, name: t.name, key: t.team_key, score };
  });
  allTeams.sort((a, b) => b.score - a.score);
  const rank = allTeams.findIndex(t => t.id === team.id) + 1;
  const schoolPrize = (db.filter('prizes', p => !user.school_id || p.school_id === user.school_id) || [])[0] || null;

  // Deadline: Friday of current week
  const deadline = '2026-12-04T17:00:00Z';

  // Filter announcements relevant to students
  const announcements = (db.getAll('announcements') || [])
    .filter(a => !a.target_role || a.target_role === 'all' || a.target_role === 'student')
    .sort((a, b) => new Date(b.created_at || b.date) - new Date(a.created_at || a.date));

  return res.json({
    success: true,
    student: {
      id: user.id,
      name: user.full_name,
      full_name: user.full_name,
      school_name: user.school_name || 'PM SHRI Kendriya Vidyalaya Balaghat',
      class_grade: user.class_grade || 'Class 10',
      class_name: user.class_name || user.class_grade || 'Class 10',
      section: user.section || 'A',
      roll_no: user.roll_no || '—',
      roll_number: user.roll_number || user.roll_no || '—',
      student_id_code: user.student_id_code || '',
      team: {
        id: team.id,
        key: team.team_key,
        name: team.name,
        leader: team.leader_name,
        color: team.theme_color
      },
      current_task: assignedTask,
      task_instructions: taskInstructions[assignedTask] || 'Follow standard environmental safety protocols.',
      current_week: currentWeek,
      deadline,
      xp: user.xp || 0,
      personal_xp: user.xp || 0,
      reward_points: user.reward_points || 0,
      badges: user.badges || ['Cadet Explorer', 'Green Defender'],
      team_weekly_score: currentWeekEval ? currentWeekEval.total_score : 0,
      team_cumulative_score: teamScore,
      monthly_rank: rank,
      total_activities_submitted: myActivities.length,
      verified_activities_count: myActivities.filter(a => a.status === 'Verified' || a.status === 'verified_by_teacher').length
    },
    team: {
      id: team.id,
      key: team.team_key,
      name: team.name,
      leader: team.leader_name,
      rank,
      month_year: activeMonth,
      total_score: teamScore,
      school_prize: schoolPrize
    },
    task: {
      week: currentWeek,
      task_category: assignedTask,
      task_name: assignedTask
    },
    activities: myActivities,
    announcements
  });
});

// POST /api/student/submit-activity
router.post(
  '/submit-activity',
  uploadMiddleware(upload.fields([
    { name: 'before_photo', maxCount: 1 },
    { name: 'after_photo', maxCount: 1 }
  ])),
  (req, res) => {
    try {
      const user = db.getById('users', req.user.id);
      const {
        week_number = 1,
        task_category,
        title,
        description,
        completion_date,
        month_year = 'December 2026'
      } = req.body;

      const actTitle = (title || req.body.activity_title || '').trim();
      const actDesc = (description || req.body.desc || '').trim();
      const actWeek = parseInt(week_number || req.body.week || 4, 10);
      const actDate = completion_date || req.body.activity_date || new Date().toISOString().split('T')[0];

      if (!actTitle || !actDesc) {
        return res.status(400).json({ success: false, message: 'Activity title and description are required.' });
      }

      // Photos
      let before_photo = '/assets/sample-school-plant.jpg';
      let after_photo = '/assets/sample-school-plant.jpg';

      if (req.files) {
        if (req.files.before_photo && req.files.before_photo[0]) {
          before_photo = '/uploads/' + req.files.before_photo[0].filename;
        }
        if (req.files.after_photo && req.files.after_photo[0]) {
          after_photo = '/uploads/' + req.files.after_photo[0].filename;
        }
      }

      // Team (scoped to student's school when available)
      const allRawTeams = db.getAll('teams') || [];
      const schoolTeams = user.school_id ? allRawTeams.filter(t => t.school_id === user.school_id) : [];
      const teams = schoolTeams.length > 0 ? schoolTeams : allRawTeams;
      const team = teams.find(t => t.id === user.team_id) || allRawTeams.find(t => t.id === user.team_id) || teams[0] || {
        id: 'team-a',
        team_key: 'A',
        name: 'Team A – Green Guardians'
      };
      const assignedTask = task_category || db.getAssignedTask(team.team_key, actWeek);

      const newActivity = {
        id: 'act-' + Date.now().toString().slice(-6),
        student_id: user.id,
        student_name: user.full_name,
        school_id: user.school_id || 'sch-001',
        school_name: user.school_name || 'PM SHRI Kendriya Vidyalaya Balaghat',
        team_id: team.id,
        team_name: team.name,
        week: actWeek,
        week_number: actWeek,
        month_year,
        task_category: assignedTask,
        title: actTitle,
        description: actDesc,
        before_photo,
        after_photo,
        activity_date: actDate,
        completion_date: actDate,
        status: 'Submitted', // Must be verified by teacher
        teacher_remarks: null,
        teacher_feedback: null,
        verified_by: null,
        created_at: new Date().toISOString()
      };

      db.insert('student_activities', newActivity);

      // Student gets participation XP for logging an activity
      db.update('users', user.id, {
        xp: (user.xp || 0) + 15
      });
      db.insert('xp_transactions', {
        user_id: user.id,
        request_id: null,
        xp: 15,
        reason: `Submitted activity: ${actTitle} (${assignedTask})`
      });

      db.audit(user.id, user.full_name, 'STUDENT_ACTIVITY_SUBMITTED', `Submitted activity ${newActivity.id} for Week ${week_number}`);

      return res.status(201).json({
        success: true,
        message: 'Activity submitted successfully! Your teacher will review and verify your contribution.',
        activity: newActivity
      });
    } catch (err) {
      console.error('Submit activity error:', err);
      return res.status(500).json({ success: false, message: 'Server error while submitting activity.' });
    }
  }
);

// GET /api/student/my-activities
router.get('/my-activities', (req, res) => {
  const all = db.getAll('student_activities');
  const my = all.filter(a => a.student_id === req.user.id);
  my.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  return res.json({ success: true, activities: my });
});

module.exports = router;
