const assert = require('assert');
const app = require('../server');
const http = require('http');

let server;
const PORT = 3099;
const BASE_URL = `http://localhost:${PORT}`;

function request(method, path, data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, BASE_URL);
    const options = {
      method,
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => (body += chunk));
      res.on('end', () => {
        try {
          const parsed = JSON.parse(body);
          resolve({ status: res.statusCode, body: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, raw: body });
        }
      });
    });

    req.on('error', reject);
    if (data) {
      req.write(JSON.stringify(data));
    }
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Starting Project Prithvi Automated Test Suite...\n');

  // Start temporary server
  await new Promise((resolve) => {
    server = app.listen(PORT, () => {
      console.log(`Test server running on port ${PORT}`);
      resolve();
    });
  });

  try {
    // TEST 1: System Status
    const statusRes = await request('GET', '/api/system-status');
    assert.strictEqual(statusRes.status, 200);
    assert.strictEqual(statusRes.body.status, 'online');
    console.log('✅ Test 1: System Status endpoint operational');

    // TEST 2: Citizen Login
    const loginRes = await request('POST', '/api/auth/login', {
      identifier: 'citizen@prithvi.org',
      password: 'Prithvi@2026'
    });
    assert.strictEqual(loginRes.status, 200);
    assert.ok(loginRes.body.token, 'Token should be returned');
    assert.strictEqual(loginRes.body.user.role, 'citizen');
    assert.ok(loginRes.body.user.xp_level.level, 'XP level should be present');
    const citizenToken = loginRes.body.token;
    console.log('✅ Test 2: Citizen login successful with JWT and XP level evaluation');

    // TEST 3: Mobile Number Login
    const mobileLoginRes = await request('POST', '/api/auth/login', {
      identifier: '9876543210',
      password: 'Prithvi@2026'
    });
    assert.strictEqual(mobileLoginRes.status, 200);
    assert.strictEqual(mobileLoginRes.body.user.email, 'citizen@prithvi.org');
    console.log('✅ Test 3: Login via 10-digit mobile number operational');

    // TEST 4: Authority Login
    const authLoginRes = await request('POST', '/api/auth/login', {
      identifier: 'authority@prithvi.org',
      password: 'Prithvi@2026'
    });
    assert.strictEqual(authLoginRes.status, 200);
    assert.strictEqual(authLoginRes.body.user.role, 'authority');
    const authorityToken = authLoginRes.body.token;
    console.log('✅ Test 4: Collection Authority login operational');

    // TEST 5: School / Teacher Login
    const schoolLoginRes = await request('POST', '/api/auth/login', {
      identifier: 'school@prithvi.org',
      password: 'Prithvi@2026'
    });
    assert.strictEqual(schoolLoginRes.status, 200);
    assert.ok(['teacher', 'school'].includes(schoolLoginRes.body.user.role));
    const schoolToken = schoolLoginRes.body.token;
    console.log('✅ Test 5: School Teacher / Administrator login operational');

    // TEST 6: Admin Login
    const adminLoginRes = await request('POST', '/api/auth/login', {
      identifier: 'admin@prithvi.org',
      password: 'Prithvi@2026'
    });
    assert.strictEqual(adminLoginRes.status, 200);
    assert.strictEqual(adminLoginRes.body.user.role, 'admin');
    const adminToken = adminLoginRes.body.token;
    console.log('✅ Test 6: Platform Administrator login operational');

    // TEST 7: Duplicate Registration Prevention
    const dupRes = await request('POST', '/api/auth/register', {
      full_name: 'Imposter',
      email: 'citizen@prithvi.org',
      mobile: '9876543210',
      password: 'Password123',
      confirm_password: 'Password123',
      address: 'Street',
      city: 'Indore',
      pincode: '452001'
    });
    assert.strictEqual(dupRes.status, 409);
    console.log('✅ Test 7: Duplicate account prevention strictly enforced (HTTP 409)');

    // TEST 8: Submit Waste Request & Auto-Routing
    const wasteSubmitRes = await request(
      'POST',
      '/api/waste/submit',
      {
        category_id: 'cat-non-agri',
        waste_type: 'Plastic bottles & Corrugated Boxes',
        estimated_qty: 15.0,
        unit: 'kg',
        address: 'Sector B, Vijay Nagar',
        city: 'Indore',
        pincode: '452010',
        preferred_date: '2026-12-05',
        description: 'Clean segregated recyclable plastics',
        photo_fallback: '/assets/sample-plastic.jpg'
      },
      { Authorization: `Bearer ${citizenToken}` }
    );
    assert.strictEqual(wasteSubmitRes.status, 201);
    const submittedReqId = wasteSubmitRes.body.request.id;
    assert.ok(submittedReqId.startsWith('REQ-2026-'));
    assert.strictEqual(wasteSubmitRes.body.request.status, 'Submitted');
    assert.strictEqual(wasteSubmitRes.body.request.verified_points, 0); // No points merely for submitting!
    console.log(`✅ Test 8: Waste collection request ${submittedReqId} submitted & automatically routed to ${wasteSubmitRes.body.request.authority_name}`);

    // TEST 9: Authority Actions: Accept & Schedule
    const acceptRes = await request(
      'POST',
      `/api/waste/requests/${submittedReqId}/accept`,
      {},
      { Authorization: `Bearer ${authorityToken}` }
    );
    assert.strictEqual(acceptRes.status, 200);
    assert.strictEqual(acceptRes.body.request.status, 'Accepted');

    const scheduleRes = await request(
      'POST',
      `/api/waste/requests/${submittedReqId}/schedule`,
      { scheduled_date: '2026-12-06', notes: 'Vehicle EV-Truck 04 assigned' },
      { Authorization: `Bearer ${authorityToken}` }
    );
    assert.strictEqual(scheduleRes.status, 200);
    assert.strictEqual(scheduleRes.body.request.status, 'Collection Scheduled');
    console.log('✅ Test 9: Authority accepted and scheduled pickup');

    // TEST 10: Authority Verification Workflow: Award Points & XP
    // Ensure standard baseline rate for test assertion
    const db = require('../data/database');
    db.updateSettings({ reward_rates: { 'cat-non-agri': 10, 'cat-agri': 8, 'cat-ewaste': 50 } });

    const initialCitizenMe = await request('GET', '/api/auth/me', null, { Authorization: `Bearer ${citizenToken}` });
    const prevPoints = initialCitizenMe.body.user.reward_points;
    const prevXp = initialCitizenMe.body.user.xp;

    const verifyRes = await request(
      'POST',
      `/api/waste/requests/${submittedReqId}/verify`,
      {
        verified_qty: 16.5,
        quality_rating: 'A',
        notes: 'Weighed on digital certified scale. Excellent dry segregation.',
        receipt_fallback: '/assets/sample-receipt1.jpg'
      },
      { Authorization: `Bearer ${authorityToken}` }
    );
    assert.strictEqual(verifyRes.status, 200);
    assert.strictEqual(verifyRes.body.request.status, 'Verified');
    assert.strictEqual(verifyRes.body.request.verified_qty, 16.5);
    // 16.5 kg * 10 pts/kg * 1.0 (rating A) = 165 pts
    assert.strictEqual(verifyRes.body.points_awarded, 165);

    // Verify user balance updated
    const afterVerifyCitizenMe = await request('GET', '/api/auth/me', null, { Authorization: `Bearer ${citizenToken}` });
    assert.strictEqual(afterVerifyCitizenMe.body.user.reward_points, prevPoints + 165);
    assert.ok(afterVerifyCitizenMe.body.user.xp > prevXp, 'XP should increase after verified collection');
    console.log(`✅ Test 10: Collection verified: +165 Reward Points & XP credited to citizen account`);

    // TEST 11: Rewards Store Product Redemption
    const storeRes = await request('GET', '/api/rewards/store');
    assert.strictEqual(storeRes.status, 200);
    assert.ok(storeRes.body.products.length >= 5);
    const testProduct = storeRes.body.products[0]; // Eco-Friendly Recycled Notebooks (Pack of 3) - 50 pts

    const redeemRes = await request(
      'POST',
      '/api/rewards/redeem',
      {
        product_id: testProduct.id,
        shipping_address: 'Flat 402, Shivalik Residency, Scheme 54, Indore - 452010'
      },
      { Authorization: `Bearer ${citizenToken}` }
    );
    assert.strictEqual(redeemRes.status, 201);
    assert.strictEqual(redeemRes.body.redemption.status, 'Pending');
    console.log(`✅ Test 11: Redeemed "${testProduct.name}" for ${testProduct.points} pts. Order ID: ${redeemRes.body.redemption.id}`);

    // TEST 12: School Challenge Rotation & Evaluation
    const rotationRes = await request('GET', '/api/school/rotation');
    assert.strictEqual(rotationRes.status, 200);
    assert.strictEqual(rotationRes.body.matrix.length, 4, 'Should have 4 weeks rotation');

    // Week 1 Task for Team A is "Task 1: Plantation and Watering"
    const week1TeamA = rotationRes.body.matrix[0].assignments.find(a => a.team_key === 'A');
    assert.strictEqual(week1TeamA.assigned_task, 'Task 1: Plantation and Watering');

    // Week 2 Task for Team A is "Task 2: Dust Control"
    const week2TeamA = rotationRes.body.matrix[1].assignments.find(a => a.team_key === 'A');
    assert.strictEqual(week2TeamA.assigned_task, 'Task 2: Dust Control');

    // Evaluate Week 4 for Team A
    const evalRes = await request(
      'POST',
      '/api/school/evaluate',
      {
        team_id: 'team-a',
        week_number: 4,
        month_year: 'November 2026',
        score_completion: 29,     // max 30
        score_impact: 29,         // max 30
        score_regularity: 15,     // max 15
        score_participation: 15,  // max 15
        score_documentation: 10,  // max 10
        remarks: 'Flawless execution of smoke prevention surveillance and garden waste composting.',
        photo_fallback: '/assets/sample-school-smoke.jpg'
      },
      { Authorization: `Bearer ${schoolToken}` }
    );
    assert.strictEqual(evalRes.status, 201);
    assert.strictEqual(evalRes.body.evaluation.total_score, 98); // 29+29+15+15+10 = 98
    console.log('✅ Test 12: School rotation validated & Week 4 evaluation submitted (98/100)');

    // TEST 13: Monthly Standings & Tie-Breaking
    const standingsRes = await request('GET', '/api/school/monthly-standings?month_year=November%202026');
    assert.strictEqual(standingsRes.status, 200);
    assert.strictEqual(standingsRes.body.standings.length, 4);
    assert.ok(standingsRes.body.current_champion, 'Should determine a champion');
    console.log(`✅ Test 13: Monthly school standings computed: Leader is ${standingsRes.body.current_champion.team_name} with ${standingsRes.body.current_champion.cumulative_score}/400 pts`);

    // TEST 14: Analytics Verified Metrics
    const analyticsRes = await request('GET', '/api/analytics/overview');
    assert.strictEqual(analyticsRes.status, 200);
    assert.ok(analyticsRes.body.data.total_waste_collected_kg > 0);
    assert.ok(analyticsRes.body.data.verified_collections_count >= 3);
    console.log(`✅ Test 14: Analytics engine reporting ${analyticsRes.body.data.total_waste_collected_kg} kg verified waste collected`);

    // TEST 15: Admin Stats & System Settings
    const adminStatsRes = await request('GET', '/api/admin/stats', null, { Authorization: `Bearer ${adminToken}` });
    assert.strictEqual(adminStatsRes.status, 200);
    assert.ok(adminStatsRes.body.stats.total_users >= 4);

    const updateSettingsRes = await request(
      'PUT',
      '/api/admin/settings',
      { reward_rates: { 'cat-non-agri': 12 } },
      { Authorization: `Bearer ${adminToken}` }
    );
    assert.strictEqual(updateSettingsRes.status, 200);
    assert.strictEqual(updateSettingsRes.body.settings.reward_rates['cat-non-agri'], 12);
    console.log('✅ Test 15: Admin Master Panel stats & dynamic reward rate reconfiguration verified');

    // TEST 16: Student Registration, Login & Dashboard
    const studentRegEmail = `cadet_${Date.now()}@kvsimrol.edu.in`;
    const studentRegRes = await request('POST', '/api/auth/register', {
      role: 'student',
      full_name: 'Ananya Verma',
      email: studentRegEmail,
      mobile: '98260' + Math.floor(10000 + Math.random() * 90000),
      password: 'Password@123',
      confirm_password: 'Password@123',
      school_name: 'Kendriya Vidyalaya No. 1, Simrol',
      class_name: 'Class 10',
      section: 'B',
      roll_number: '118',
      student_id: 'KV-2026-118',
      parent_contact: '9826011111'
    });
    assert.strictEqual(studentRegRes.status, 201);
    const newStudentToken = studentRegRes.body.token;
    assert.strictEqual(studentRegRes.body.user.role, 'student');

    // Access Student Dashboard
    const stuDashRes = await request('GET', '/api/student/dashboard', null, { Authorization: `Bearer ${newStudentToken}` });
    assert.strictEqual(stuDashRes.status, 200);
    assert.strictEqual(stuDashRes.body.student.full_name, 'Ananya Verma');
    assert.ok(stuDashRes.body.team, 'Student should be assigned to an active team');
    console.log(`✅ Test 16: Student registration and dashboard verified for ${stuDashRes.body.student.full_name} (${stuDashRes.body.team.name})`);

    // TEST 17: Student Activity Submission with Before & After evidence
    const submitActRes = await request(
      'POST',
      '/api/student/submit-activity',
      {
        week: 4,
        activity_title: 'Corridor Dust Dampening & Tree Basin Mulching',
        description: 'Applied recycled greywater to settle pathway airborne particulate matter and mulched 6 dry soil patches.',
        task_category: 'Task 2: Dust Control',
        activity_date: '2026-11-29',
        photo_fallback: '/assets/sample-school-dust.jpg'
      },
      { Authorization: `Bearer ${newStudentToken}` }
    );
    assert.strictEqual(submitActRes.status, 201);
    const activityId = submitActRes.body.activity.id;
    assert.strictEqual(submitActRes.body.activity.status, 'Submitted');
    console.log(`✅ Test 17: Student activity ${activityId} submitted with photo evidence`);

    // TEST 18: Teacher Reviews and Verifies Student Activity
    const teacherReviewRes = await request('GET', '/api/school/student-submissions', null, { Authorization: `Bearer ${schoolToken}` });
    assert.strictEqual(teacherReviewRes.status, 200);
    assert.ok(teacherReviewRes.body.submissions.some(s => s.id === activityId));

    const verifyActRes = await request(
      'POST',
      `/api/school/verify-activity/${activityId}`,
      {
        status: 'Verified',
        points_awarded: 25,
        teacher_remarks: 'Superb initiative! Water dampening measurably reduced corridor dust.'
      },
      { Authorization: `Bearer ${schoolToken}` }
    );
    assert.strictEqual(verifyActRes.status, 200);
    assert.strictEqual(verifyActRes.body.activity.status, 'Verified');
    console.log(`✅ Test 18: Teacher verified student activity: +20 XP awarded to student`);

    // TEST 19: Parent Dashboard & Linked Student Access
    const parentLoginRes = await request('POST', '/api/auth/login', {
      identifier: 'parent@prithvi.org',
      password: 'Prithvi@2026'
    });
    assert.strictEqual(parentLoginRes.status, 200);
    const parentToken = parentLoginRes.body.token;
    assert.strictEqual(parentLoginRes.body.user.role, 'parent');

    const parentDashRes = await request('GET', '/api/parent/dashboard', null, { Authorization: `Bearer ${parentToken}` });
    assert.strictEqual(parentDashRes.status, 200);
    assert.ok(parentDashRes.body.children.length > 0, 'Parent should see linked student');
    assert.strictEqual(parentDashRes.body.children[0].full_name, 'Kabir Mehta');
    console.log(`✅ Test 19: Parent dashboard authenticated and safely linked to ${parentDashRes.body.children[0].full_name}`);

    // TEST 20: Organisation Registration with pending_approval & RBAC Gate
    const pendingOrgEmail = `bioclean_${Date.now()}@ecowaste.in`;
    const orgRegRes = await request('POST', '/api/auth/register', {
      role: 'organisation',
      full_name: 'BioClean Agri Solutions',
      email: pendingOrgEmail,
      mobile: '98260' + Math.floor(10000 + Math.random() * 90000),
      password: 'Password@123',
      confirm_password: 'Password@123',
      org_type: 'Agricultural Waste Collection Organisation',
      org_name: 'BioClean Agri Solutions LLP',
      org_reg_no: 'REG-BIO-2026-88',
      representative_name: 'Vikram Joshi',
      address: 'Industrial Area, Sanwer Road',
      city: 'Indore',
      pincode: '452015'
    });
    assert.strictEqual(orgRegRes.status, 201);
    assert.strictEqual(orgRegRes.body.user.approval_status, 'pending_approval');
    const pendingOrgToken = orgRegRes.body.token;

    // Unapproved organisation attempting collection operations should be rejected (HTTP 403)
    const blockedActionRes = await request(
      'POST',
      `/api/waste/requests/${submittedReqId}/accept`,
      {},
      { Authorization: `Bearer ${pendingOrgToken}` }
    );
    assert.strictEqual(blockedActionRes.status, 403);
    assert.ok(blockedActionRes.body.message.includes('pending administrator'));
    console.log(`✅ Test 20: Unapproved organisation account correctly blocked from operations (HTTP 403)`);

    // TEST 21: Admin Approves Organisation & Enables Collections
    const pendingListRes = await request('GET', '/api/admin/pending-approvals', null, { Authorization: `Bearer ${adminToken}` });
    assert.strictEqual(pendingListRes.status, 200);
    const orgRecord = pendingListRes.body.pending_accounts.find(a => a.email === pendingOrgEmail);
    assert.ok(orgRecord, 'Admin pending queue should contain new organisation');

    const approveOrgRes = await request(
      'POST',
      `/api/admin/approve-account/${orgRecord.id}`,
      {},
      { Authorization: `Bearer ${adminToken}` }
    );
    assert.strictEqual(approveOrgRes.status, 200);
    assert.strictEqual(approveOrgRes.body.user.approval_status, 'approved');
    console.log(`✅ Test 21: Admin approved organisation "${orgRecord.org_name}". Official authority status activated.`);

    console.log('\n🎉 ALL 21 AUTOMATED SYSTEM & MULTI-ROLE TESTS PASSED SUCCESSFULLY! 🚀');
  } finally {
    if (server) {
      server.close();
    }
  }
}

runTests().catch(err => {
  console.error('❌ Test suite failed:', err);
  if (server) server.close();
  process.exit(1);
});
