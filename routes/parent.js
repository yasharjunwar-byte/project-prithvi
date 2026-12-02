const express = require('express');
const db = require('../data/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = express.Router();

// All routes here require parent or admin role
router.use(requireAuth, requireRole('parent', 'admin'));

// GET /api/parent/dashboard
router.get('/dashboard', (req, res) => {
  const user = db.getById('users', req.user.id);
  if (!user) return res.status(404).json({ success: false, message: 'Parent account not found.' });

  const isPending = user.status === 'pending_approval' || user.approval_status === 'pending_approval';

  // Find linked children in parent_student_links (only show full student details once link & parent approved)
  const allLinks = db.getAll('parent_student_links') || [];
  const myLinks = allLinks.filter(l => l.parent_id === user.id);

  // Get student details for each linked child
  const children = myLinks.map(link => {
    const linkVerified = link.status === 'verified' || link.status === 'approved';
    let student = null;
    if (linkVerified && !isPending) {
      if (link.student_id) {
        student = db.getById('users', link.student_id);
      }
      if (!student && link.student_name) {
        student = db.find('users', u => u.role === 'student' && (u.full_name || '').toLowerCase() === link.student_name.toLowerCase());
      }
    }

    if (!student || !linkVerified || isPending) {
      return {
        link_id: link.id,
        name: link.student_name || user.child_name || 'Student',
        full_name: link.student_name || user.child_name || 'Student',
        school_name: link.school_name || user.child_school_name || 'PM SHRI Kendriya Vidyalaya Balaghat',
        relationship: link.relationship || user.relationship || 'Parent',
        status: isPending ? 'pending_approval' : (link.status || 'pending_approval'),
        verified: false,
        student_data: null
      };
    }

    // Student team (safe fallback)
    const teams = db.getAll('teams') || [];
    const team = teams.find(t => t.id === student.team_id) || teams[0] || {
      id: 'team-a',
      team_key: 'A',
      name: 'Team A – Green Guardians',
      leader_name: 'To be assigned',
      theme_color: '#10b981'
    };
    const teamKey = team.team_key || 'A';
    const currentWeek = 4;
    const assignedTask = db.getAssignedTask(teamKey, currentWeek);

    // Student activities
    const studentActivities = db.filter('student_activities', a => a.student_id === student.id);
    studentActivities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

    // Team score
    const evals = db.filter('evaluations', e => e.team_id === team.id && e.month_year === 'November 2026');
    const teamScore = evals.reduce((sum, e) => sum + (e.total_score || 0), 0);

    return {
      link_id: link.id,
      student_id: student.id,
      name: student.full_name,
      full_name: student.full_name,
      school_name: student.school_name,
      class_grade: student.class_grade,
      class_name: student.class_grade || student.class_name || 'Class 10',
      section: student.section,
      roll_no: student.roll_no,
      roll_number: student.roll_no || student.roll_number,
      student_id_code: student.student_id_code,
      relationship: link.relationship,
      status: link.status || 'verified',
      verified: true,
      team: {
        id: team.id,
        name: team.name,
        leader: team.leader_name,
        color: team.theme_color,
        cumulative_score: teamScore
      },
      current_task: assignedTask,
      current_week: currentWeek,
      xp: student.xp || 0,
      reward_points: student.reward_points || 0,
      badges: student.badges || ['Cadet Explorer', 'Green Defender'],
      activities: studentActivities,
      completed_count: studentActivities.filter(a => a.status === 'Verified' || a.status === 'verified_by_teacher').length,
      pending_count: studentActivities.filter(a => a.status === 'Submitted' || a.status === 'submitted').length
    };
  });

  // Announcements targeted to parent or all
  const announcements = (db.getAll('announcements') || [])
    .filter(a => !a.target_role || a.target_role === 'all' || a.target_role === 'parent')
    .sort((a, b) => new Date(b.created_at || b.date) - new Date(a.created_at || a.date));

  return res.json({
    success: true,
    parent: {
      id: user.id,
      name: user.full_name,
      full_name: user.full_name,
      email: user.email,
      mobile: user.mobile,
      status: user.status,
      approval_status: user.approval_status || user.status,
      children_count: children.length
    },
    children,
    announcements
  });
});

// GET /api/parent/child/:studentId/activities
router.get('/child/:studentId/activities', (req, res) => {
  const { studentId } = req.params;

  // Strict Security Check: Verify that this child is actually linked to the authenticated parent!
  if (req.user.role !== 'admin') {
    const isLinked = db.find('parent_student_links', l => l.parent_id === req.user.id && (l.student_id === studentId || l.student_id === null));
    if (!isLinked) {
      return res.status(403).json({ success: false, message: 'Access denied. You can only view activities of your linked children.' });
    }
  }

  const activities = db.filter('student_activities', a => a.student_id === studentId);
  activities.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  return res.json({ success: true, activities });
});

module.exports = router;
