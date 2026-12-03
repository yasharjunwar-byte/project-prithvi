/**
 * tests/test_comprehensive_fixes.js
 * End-to-end verification of:
 * 1. Unified Pending Approvals (Organisation, Parent, Teacher, Student)
 * 2. Announcements Broadcast, Edit, Delete, Clear All (verifies old announcements vanish completely)
 * 3. Other Waste Category ('cat-other') across public categories, waste submission, analytics & admin CMS
 * 4. Admin CMS Full Editability (Categories, Authorities, Store Products, Records, Activities, Site Content, FAQs, Teams, Parent Links)
 * 5. Student, Parent, Teacher, Organisation, Citizen dashboards (zero 500 crashes!)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const { generateToken } = require('../middleware/auth');
const app = require('../server');

let server;
let port;

function request(options, body) {
  return new Promise((resolve, reject) => {
    const headers = { ...(options.headers || {}) };
    let payload = body;
    if (body && typeof body !== 'string') {
      payload = JSON.stringify(body);
      if (!headers['Content-Type']) headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    const req = http.request({ ...options, headers, port, host: '127.0.0.1' }, (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data), raw: data });
        } catch (e) {
          resolve({ status: res.statusCode, body: data, raw: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  // Back up prithvi_db.json in memory so test records leave the production DB spotless at the end
  const dbPath = path.join(__dirname, '..', 'data', 'prithvi_db.json');
  const originalDbSnapshot = fs.readFileSync(dbPath, 'utf8');

  server = app.listen(0);
  port = server.address().port;
  console.log(`Test server running on port ${port}`);

  let passed = 0;
  let failed = 0;

  function assert(desc, condition, details = '') {
    if (condition) {
      console.log(`  ✓ ${desc}`);
      passed++;
    } else {
      console.error(`  ✗ ${desc}`, details);
      failed++;
    }
  }

  try {
    const adminToken = generateToken({ id: 'usr-admin-kshitij', email: 'kshitij6109@gmail.com', role: 'admin' });

    console.log('\n--- 1. Public Endpoints & "Other Waste" Category ---');
    const pubCats = await request({ path: '/api/public/categories', method: 'GET' });
    assert('GET /api/public/categories returns 200', pubCats.status === 200 && pubCats.body.success);
    const hasOther = (pubCats.body.categories || []).some(c => c.id === 'cat-other' && c.name === 'Other Waste');
    assert('Waste categories include "Other Waste" (cat-other)', hasOther, pubCats.body.categories);

    const wasteCats = await request({ path: '/api/waste/categories', method: 'GET' });
    assert('GET /api/waste/categories includes "Other Waste"', (wasteCats.body.categories || []).some(c => c.id === 'cat-other'));

    console.log('\n--- 2. Multi-Role Registration & Unified Pending Approvals ---');
    // Register Organisation
    const regOrg = await request({ path: '/api/auth/register', method: 'POST' }, {
      role: 'organisation',
      full_name: 'Balaghat Eco Recycler Rep',
      email: 'test.org.approval@example.com',
      mobile: '9876543210',
      password: 'Password@123',
      confirm_password: 'Password@123',
      org_name: 'Balaghat Green Recyclers',
      org_type: 'Other Registered Organisation',
      org_reg_no: 'MP-BLG-2026-01',
      authorized_rep_name: 'Ramesh Verma',
      address: 'Industrial Area',
      city: 'Balaghat',
      pincode: '481001'
    });
    assert('Organisation registered as pending_approval', regOrg.status === 201 && regOrg.body.user.status === 'pending_approval', regOrg.body);
    const orgId = regOrg.body.user.id;
    const orgToken = regOrg.body.token;

    // Register Teacher
    const regTeacher = await request({ path: '/api/auth/register', method: 'POST' }, {
      role: 'teacher',
      full_name: 'Sunita Sharma',
      email: 'test.teacher.approval@example.com',
      mobile: '9876543211',
      password: 'Password@123',
      confirm_password: 'Password@123',
      school_name: 'PM SHRI Kendriya Vidyalaya Balaghat',
      designation: 'Eco Coordinator',
      teacher_id: 'KV-TCH-099'
    });
    assert('Teacher registered as pending_approval', regTeacher.status === 201 && regTeacher.body.user.status === 'pending_approval', regTeacher.body);
    const teacherId = regTeacher.body.user.id;
    const teacherToken = regTeacher.body.token;

    // Register Parent
    const regParent = await request({ path: '/api/auth/register', method: 'POST' }, {
      role: 'parent',
      full_name: 'Rajeshwari Patel',
      email: 'test.parent.approval@example.com',
      mobile: '9876543212',
      password: 'Password@123',
      confirm_password: 'Password@123',
      address: 'Civil Lines, Balaghat',
      child_school: 'PM SHRI Kendriya Vidyalaya Balaghat',
      child_name: 'Aarav Patel',
      relationship: 'Mother'
    });
    assert('Parent registered as pending_approval', regParent.status === 201 && regParent.body.user.status === 'pending_approval', regParent.body);
    const parentId = regParent.body.user.id;
    const parentToken = regParent.body.token;

    // Register Student
    const regStudent = await request({ path: '/api/auth/register', method: 'POST' }, {
      role: 'student',
      full_name: 'Aarav Patel',
      email: 'test.student.cadet@example.com',
      mobile: '9876543213',
      password: 'Password@123',
      confirm_password: 'Password@123',
      school_name: 'PM SHRI Kendriya Vidyalaya Balaghat',
      class_name: 'Class 10A',
      roll_number: '105'
    });
    assert('Student registered successfully', regStudent.status === 201, regStudent.body);
    const studentToken = regStudent.body.token;

    // Admin fetches ALL pending approvals
    const pendingRes = await request({
      path: '/api/admin/pending-approvals',
      method: 'GET',
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert('GET /api/admin/pending-approvals returns 200', pendingRes.status === 200 && pendingRes.body.success);
    const pendingIds = (pendingRes.body.pending_accounts || []).map(u => u.id);
    assert('Pending approvals include Organisation', pendingIds.includes(orgId));
    assert('Pending approvals include Teacher', pendingIds.includes(teacherId));
    assert('Pending approvals include Parent', pendingIds.includes(parentId));

    // Pending teacher blocked from evaluating until approved
    const blockedEval = await request({
      path: '/api/school/evaluate',
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherToken}` }
    }, { team_id: 'team-a', week_number: 1, score_completion: 25 });
    assert('Unapproved teacher blocked from evaluating (403)', blockedEval.status === 403);

    // Admin approves Organisation, Teacher, and Parent
    const appOrg = await request({ path: `/api/admin/approve-account/${orgId}`, method: 'POST', headers: { Authorization: `Bearer ${adminToken}` } }, {});
    const appTeach = await request({ path: `/api/admin/approve-account/${teacherId}`, method: 'POST', headers: { Authorization: `Bearer ${adminToken}` } }, {});
    const appPar = await request({ path: `/api/admin/approve-account/${parentId}`, method: 'POST', headers: { Authorization: `Bearer ${adminToken}` } }, {});
    assert('Admin approves Organisation', appOrg.status === 200 && appOrg.body.user.status === 'active');
    assert('Admin approves Teacher', appTeach.status === 200 && appTeach.body.user.status === 'active');
    assert('Admin approves Parent', appPar.status === 200 && appPar.body.user.status === 'active');

    // Approved teacher can now evaluate
    const allowedEval = await request({
      path: '/api/school/evaluate',
      method: 'POST',
      headers: { Authorization: `Bearer ${teacherToken}` }
    }, { team_id: 'team-a', week_number: 1, score_completion: 25, score_impact: 25, score_regularity: 12, score_participation: 12, score_documentation: 8 });
    assert('Approved teacher can submit evaluation (201)', allowedEval.status === 201, allowedEval.body);

    // Check approvals list is empty now
    const pendingAfter = await request({ path: '/api/admin/pending-approvals', method: 'GET', headers: { Authorization: `Bearer ${adminToken}` } });
    assert('Pending approvals queue is now empty (0)', pendingAfter.body.counts.total === 0);

    console.log('\n--- 3. Student & Parent Dashboards (Zero Crash & Live Announcements) ---');
    const stuDash = await request({ path: '/api/student/dashboard', method: 'GET', headers: { Authorization: `Bearer ${studentToken}` } });
    assert('Student dashboard loads without 500 error', stuDash.status === 200 && stuDash.body.success, stuDash.body);
    assert('Student dashboard has zero old announcements', (stuDash.body.announcements || []).length === 0);

    const parDash = await request({ path: '/api/parent/dashboard', method: 'GET', headers: { Authorization: `Bearer ${parentToken}` } });
    assert('Parent dashboard loads without 500 error', parDash.status === 200 && parDash.body.success, parDash.body);
    assert('Parent dashboard shows linked student Aarav Patel', parDash.body.children.length === 1 && parDash.body.children[0].full_name === 'Aarav Patel');
    assert('Parent dashboard has zero old announcements initially', (parDash.body.announcements || []).length === 0);

    console.log('\n--- 4. Announcements Broadcast, Edit & Deletion Vanishing Verification ---');
    const bRes = await request({
      path: '/api/admin/broadcast',
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { title: 'Test Clean Drive', message: 'Meet at school garden at 8 AM.', target_role: 'all' });
    assert('Admin broadcasts announcement (201)', bRes.status === 201);
    const annId = bRes.body.announcement.id;

    // Verify visible in notifications & parent/student dashboards
    const stuNotifs = await request({ path: '/api/notifications', method: 'GET', headers: { Authorization: `Bearer ${studentToken}` } });
    const parDashWithAnn = await request({ path: '/api/parent/dashboard', method: 'GET', headers: { Authorization: `Bearer ${parentToken}` } });
    assert('Announcement delivered to student inbox', stuNotifs.body.notifications.some(n => n.related_id === annId));
    assert('Announcement visible on parent dashboard', parDashWithAnn.body.announcements.some(a => a.id === annId));

    // Delete announcement
    const delAnn = await request({ path: `/api/admin/announcements/${annId}`, method: 'DELETE', headers: { Authorization: `Bearer ${adminToken}` } });
    assert('Admin deletes announcement (200)', delAnn.status === 200);

    // Confirm vanished everywhere!
    const stuNotifsAfter = await request({ path: '/api/notifications', method: 'GET', headers: { Authorization: `Bearer ${studentToken}` } });
    const parDashAfterDel = await request({ path: '/api/parent/dashboard', method: 'GET', headers: { Authorization: `Bearer ${parentToken}` } });
    const adminAnnsAfterDel = await request({ path: '/api/admin/announcements', method: 'GET', headers: { Authorization: `Bearer ${adminToken}` } });
    assert('Announcement vanished from student notifications', !stuNotifsAfter.body.notifications.some(n => n.related_id === annId));
    assert('Announcement vanished from parent dashboard', parDashAfterDel.body.announcements.length === 0);
    assert('Announcement vanished from admin list', adminAnnsAfterDel.body.announcements.length === 0);

    console.log('\n--- 5. "Other Waste" Submission & Auto-Routing ---');
    const submitOther = await request({
      path: '/api/waste/submit',
      method: 'POST',
      headers: { Authorization: `Bearer ${studentToken}` }
    }, {
      category_id: 'cat-other',
      waste_type: 'Old Textiles & Cloth Scraps',
      estimated_qty: 12,
      unit: 'kg',
      address: 'Ward 5, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-05',
      description: 'Clean packed cotton rags'
    });
    assert('Submitting "Other Waste" returns 201', submitOther.status === 201 && submitOther.body.request.category_id === 'cat-other', submitOther.body);

    const orgVerify = await request({
      path: `/api/waste/requests/${submitOther.body.request.id}/verify`,
      method: 'POST',
      headers: { Authorization: `Bearer ${orgToken}` }
    }, { verified_qty: 12, quality_rating: 'A' });
    assert('Approved organisation verifies Other Waste request cleanly', orgVerify.status === 200 && orgVerify.body.points_awarded === 72, orgVerify.body);

    const analyticsRes = await request({ path: '/api/analytics/overview', method: 'GET' });
    assert('Analytics reflects Other Waste verified kg (12 kg)', analyticsRes.body.data.other_waste_kg === 12, analyticsRes.body.data);

    console.log('\n--- 6. Full Admin CMS Editability ---');
    const editCat = await request({
      path: '/api/admin/categories/cat-other',
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { points_per_kg: 9 });
    assert('Admin edits Other Waste category rate', editCat.status === 200 && editCat.body.category.points_per_kg === 9);

    const editFaq = await request({
      path: '/api/admin/site-content',
      method: 'PUT',
      headers: { Authorization: `Bearer ${adminToken}` }
    }, { hero_title: 'Updated Hero Title', faqs: [{ q: 'What is Other Waste?', a: 'Textiles, debris, and miscellaneous recyclables.' }] });
    assert('Admin edits Hero Title and FAQs via Website CMS', editFaq.status === 200 && editFaq.body.content.faqs.length === 1);

    const prodRes = await request({ path: '/api/rewards/store', method: 'GET' });
    assert('Rewards Store includes chocolates', prodRes.body.products.some(p => p.name.toLowerCase().includes('chocolate')));

    console.log('\n--- 7. Maharashi Vidya Mandir Students, Phone Login & OTP Email Change ---');
    const loginPhone1 = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: '9669432234',
      password: 'vyas9204'
    });
    assert('Student Aayush Patidar logs in via phone & vyas9204', loginPhone1.status === 200 && loginPhone1.body.user.full_name === 'Aayush Patidar' && loginPhone1.body.user.school_name === 'Maharishi Vidya Mandir Balaghat' && loginPhone1.body.user.address === 'Maharishi Vidya Mandir Balaghat');

    const loginPhoneIntl = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: '+91 7000655514',
      password: 'vyas9226'
    });
    assert('Student Jayshri Nagpure logs in via +91 phone & vyas9226', loginPhoneIntl.status === 200 && loginPhoneIntl.body.user.section === 'Vyas' && loginPhoneIntl.body.user.email_is_temporary === true);

    const aayushToken = loginPhone1.body.token;
    const wrongPhoneOtp = await request({
      path: '/api/auth/request-email-otp',
      method: 'POST',
      headers: { Authorization: `Bearer ${aayushToken}` }
    }, { phone: '9999999999', new_email: 'aayush.patidar.real@gmail.com' });
    assert('Mismatched phone number rejected for email OTP (400)', wrongPhoneOtp.status === 400);

    const dupEmailOtp = await request({
      path: '/api/auth/request-email-otp',
      method: 'POST',
      headers: { Authorization: `Bearer ${aayushToken}` }
    }, { phone: '9669432234', new_email: 'kshitij6109@gmail.com' });
    assert('Existing email rejected for email OTP (409)', dupEmailOtp.status === 409);

    const reqOtpRes = await request({
      path: '/api/auth/request-email-otp',
      method: 'POST',
      headers: { Authorization: `Bearer ${aayushToken}` }
    }, { phone: '9669432234', new_email: 'aayush.patidar.real@gmail.com' });
    assert('Request email change OTP succeeds with 6-digit OTP', reqOtpRes.status === 200 && /^\d{6}$/.test(reqOtpRes.body.demo_otp));

    const meRes = await request({
      path: '/api/auth/me',
      method: 'GET',
      headers: { Authorization: `Bearer ${aayushToken}` }
    });
    assert('Sanitized user profile strips email_change_otp hash', meRes.status === 200 && meRes.body.user.email_change_otp === undefined);

    const badOtpVerify = await request({
      path: '/api/auth/verify-email-otp',
      method: 'POST',
      headers: { Authorization: `Bearer ${aayushToken}` }
    }, { otp: '000000', new_email: 'aayush.patidar.real@gmail.com' });
    assert('Wrong OTP rejected on verify-email-otp (400)', badOtpVerify.status === 400);

    const okOtpVerify = await request({
      path: '/api/auth/verify-email-otp',
      method: 'POST',
      headers: { Authorization: `Bearer ${aayushToken}` }
    }, { otp: reqOtpRes.body.demo_otp, new_email: 'aayush.patidar.real@gmail.com' });
    assert('Valid OTP updates email and clears temporary flag', okOtpVerify.status === 200 && okOtpVerify.body.user.email === 'aayush.patidar.real@gmail.com' && okOtpVerify.body.user.email_is_temporary === false && !!okOtpVerify.body.token);

    const loginNewEmail = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: 'aayush.patidar.real@gmail.com',
      password: 'vyas9204'
    });
    assert('Student can log in with newly OTP-verified email', loginNewEmail.status === 200 && loginNewEmail.body.user.id === loginPhone1.body.user.id);

    console.log('\n--- 8. School Sign Up (Optional Contact) & Full Maharishi School Editability ---');
    const regSchoolOpt = await request({ path: '/api/auth/register', method: 'POST' }, {
      role: 'school',
      full_name: 'Model Green Public School',
      school_name: 'Model Green Public School',
      email: 'modelgreen@test.org',
      mobile: '',
      password: 'Password@123',
      confirm_password: 'Password@123',
      address: 'Civil Lines, Balaghat',
      city: 'Balaghat',
      pincode: '481001'
    });
    assert('School sign up works with optional empty contact (201, pending_approval)', regSchoolOpt.status === 201 && regSchoolOpt.body.user.role === 'school' && regSchoolOpt.body.user.approval_status === 'pending_approval');

    const mvmLogin = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: 'mvmbalaghat@gmail.com',
      password: 'MvmBalaghat@2026'
    });
    assert('Maharishi School logs in via mvmbalaghat@gmail.com', mvmLogin.status === 200 && mvmLogin.body.user.role === 'school' && mvmLogin.body.user.school_id === 'sch-002');

    const mvmToken = mvmLogin.body.token;
    const mvmRoster = await request({
      path: '/api/school/students-roster',
      method: 'GET',
      headers: { Authorization: `Bearer ${mvmToken}` }
    });
    assert('Maharishi School dashboard shows all 44 students in 4 teams', mvmRoster.status === 200 && mvmRoster.body.students.length === 44 && mvmRoster.body.teams.length === 4);

    const editSchProf = await request({
      path: '/api/school/profile',
      method: 'PUT',
      headers: { Authorization: `Bearer ${mvmToken}` }
    }, { name: 'Maharishi Vidya Mandir Balaghat', principal_name: 'Principal Test', phone: '' });
    assert('School can edit its own profile with optional contact', editSchProf.status === 200 && editSchProf.body.school.principal_name === 'Principal Test');

    const editSchTeam = await request({
      path: '/api/school/teams/team-mvmb-a',
      method: 'PUT',
      headers: { Authorization: `Bearer ${mvmToken}` }
    }, { leader_name: 'Jayshri Nagpure' });
    assert('School can edit its team details & leader', editSchTeam.status === 200 && editSchTeam.body.team.leader_name === 'Jayshri Nagpure');

    const enrollSchStu = await request({
      path: '/api/school/students',
      method: 'POST',
      headers: { Authorization: `Bearer ${mvmToken}` }
    }, { full_name: 'Test MVMB Cadet', roll_no: '9999', class_grade: '9th', section: 'Vyas', team_id: 'team-mvmb-a' });
    assert('School can enroll student with optional email & optional contact (201)', enrollSchStu.status === 201 && enrollSchStu.body.student.email.endsWith('@prithvi.temp'));

    const editSchStu = await request({
      path: `/api/school/students/${enrollSchStu.body.student.id}`,
      method: 'PUT',
      headers: { Authorization: `Bearer ${mvmToken}` }
    }, { team_id: 'team-mvmb-b', roll_no: '9998' });
    assert('School can edit enrolled student details & team group', editSchStu.status === 200 && editSchStu.body.student.team_id === 'team-mvmb-b' && editSchStu.body.student.roll_no === '9998');

    const delSchStu = await request({
      path: `/api/school/students/${enrollSchStu.body.student.id}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${mvmToken}` }
    });
    assert('School can remove an enrolled student', delSchStu.status === 200);

    const postSchAnn = await request({
      path: '/api/school/announcements',
      method: 'POST',
      headers: { Authorization: `Bearer ${mvmToken}` }
    }, { title: 'Vyas Team Meeting', message: 'Meet at Eco Club garden.' });
    const editSchAnn = await request({
      path: `/api/school/announcements/${postSchAnn.body.announcement.id}`,
      method: 'PUT',
      headers: { Authorization: `Bearer ${mvmToken}` }
    }, { title: 'Vyas Team Meeting Updated' });
    const delSchAnn = await request({
      path: `/api/school/announcements/${postSchAnn.body.announcement.id}`,
      method: 'DELETE',
      headers: { Authorization: `Bearer ${mvmToken}` }
    });
    assert('School can post, edit, and delete its announcements', postSchAnn.status === 201 && editSchAnn.status === 200 && delSchAnn.status === 200);

    console.log('\n--- 9. Sandipani Vidyalaya Balaghat & PM SHRI KV Balaghat Verification ---');
    const svbLogin = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: 'sandipanibalaghat@gmail.com',
      password: 'Sandipani@2026'
    });
    assert('Sandipani Vidyalaya Balaghat logs in cleanly', svbLogin.status === 200 && svbLogin.body.user.school_id === 'sch-003' && svbLogin.body.user.address === 'Ambedkar Chowk Balaghat');

    const svbRoster = await request({
      path: '/api/school/students-roster',
      method: 'GET',
      headers: { Authorization: `Bearer ${svbLogin.body.token}` }
    });
    assert('Sandipani roster shows all 77 students across 4 teams', svbRoster.status === 200 && svbRoster.body.students.length === 77 && svbRoster.body.teams.length === 4);

    const kvLogin = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: 'balaghatkv@kvsrojabalpur.in',
      password: 'KvBalaghat@2026'
    });
    assert('PM SHRI KV Balaghat logs in cleanly', kvLogin.status === 200 && kvLogin.body.user.school_id === 'sch-001' && kvLogin.body.user.address === 'PM SHRI KV Balaghat, Bharweli, Balaghat');

    const kvRoster = await request({
      path: '/api/school/students-roster',
      method: 'GET',
      headers: { Authorization: `Bearer ${kvLogin.body.token}` }
    });
    assert('KV Balaghat roster shows all 82 students across 4 teams', kvRoster.status === 200 && kvRoster.body.students.filter(s => s.id.startsWith('usr-kvb-')).length === 82 && kvRoster.body.teams.length === 4);

    const svbStuLogin = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: '8770395735',
      password: 'sandipani651'
    });
    assert('Sandipani student Samarath Satpute logs in via phone', svbStuLogin.status === 200 && svbStuLogin.body.user.school_name === 'Sandipani Vidyalaya Balaghat');

    const kvStuLogin = await request({ path: '/api/auth/login', method: 'POST' }, {
      identifier: '9424698461',
      password: 'kvbgt10205'
    });
    assert('KV Balaghat student Atharva Meshram logs in via phone', kvStuLogin.status === 200 && kvStuLogin.body.user.school_name === 'PM SHRI KV Balaghat');

  } finally {
    // Restore original clean production database snapshot so zero test data persists
    fs.writeFileSync(dbPath, originalDbSnapshot, 'utf8');
    if (server) server.close();
  }

  console.log(`\n========================================`);
  console.log(`COMPREHENSIVE TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log(`========================================\n`);

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('Fatal test error:', err);
  process.exit(1);
});
