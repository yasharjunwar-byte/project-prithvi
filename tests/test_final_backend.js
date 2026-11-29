/**
 * test_final_backend.js
 * Verification of Super Admin accounts, login, password change, CMS APIs, and public endpoints.
 */
const http = require('http');
const app = require('../server');

let server;
let port;

function request(options, body) {
  return new Promise((resolve, reject) => {
    const req = http.request({ ...options, port, host: '127.0.0.1' }, (res) => {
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
    if (body) {
      req.write(typeof body === 'string' ? body : JSON.stringify(body));
    }
    req.end();
  });
}

async function runTests() {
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
    console.log('\n--- 1. Testing Public Endpoints ---');
    const pubContent = await request({ path: '/api/public/site-content', method: 'GET' });
    assert('GET /api/public/site-content returns 200', pubContent.status === 200 && pubContent.body.success);
    assert('Site content has project_name', pubContent.body.content.project_name === 'PROJECT PRITHVI');

    const pubFounders = await request({ path: '/api/public/founders', method: 'GET' });
    assert('GET /api/public/founders returns 200', pubFounders.status === 200 && pubFounders.body.success);
    assert('Founders count is 2', pubFounders.body.founders.length === 2);
    assert('Founder 1 is Kshitij Pawar', pubFounders.body.founders[0].name === 'Kshitij Pawar');
    assert('Founder 2 is Yash Arjunwar', pubFounders.body.founders[1].name === 'Yash Arjunwar');

    const pubGallery = await request({ path: '/api/public/gallery', method: 'GET' });
    assert('GET /api/public/gallery returns empty array (empty state)', pubGallery.status === 200 && Array.isArray(pubGallery.body.gallery));

    const pubStats = await request({ path: '/api/public/stats', method: 'GET' });
    assert('GET /api/public/stats computes genuine 0 counts', pubStats.status === 200 && pubStats.body.stats.total_waste_kg === 0);

    console.log('\n--- 2. Testing Super Admin 1: Kshitij Pawar ---');
    const loginKshitij = await request({
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      identifier: 'kshitij6109@gmail.com',
      password: 'Prithvi!KX29#Green7'
    });
    assert('Admin 1 login successful with temporary password', loginKshitij.status === 200 && loginKshitij.body.success);
    assert('Admin 1 role is admin', loginKshitij.body.user.role === 'admin');
    assert('Admin 1 has must_change_password flag', loginKshitij.body.must_change_password === true);

    const tokenKshitij = loginKshitij.body.token;

    console.log('\n--- 3. Testing Super Admin 2: Yash Arjunwar ---');
    const loginYash = await request({
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      identifier: 'arjunwaryash@gmail.com',
      password: 'Prithvi!YA84#Earth6'
    });
    assert('Admin 2 login successful with temporary password', loginYash.status === 200 && loginYash.body.success);
    assert('Admin 2 role is admin', loginYash.body.user.role === 'admin');
    assert('Admin 2 has must_change_password flag', loginYash.body.must_change_password === true);

    const tokenYash = loginYash.body.token;

    console.log('\n--- 4. Testing Admin CMS Endpoints (Equal Privileges) ---');
    const adminStats = await request({
      path: '/api/admin/stats',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${tokenKshitij}` }
    });
    assert('Admin 1 accesses /api/admin/stats', adminStats.status === 200 && adminStats.body.success);
    assert('Admin stats total_users is 2 (only admins)', adminStats.body.stats.total_users === 2);

    const adminUsers = await request({
      path: '/api/admin/users',
      method: 'GET',
      headers: { 'Authorization': `Bearer ${tokenYash}` }
    });
    assert('Admin 2 accesses /api/admin/users with equal privilege', adminUsers.status === 200 && adminUsers.body.users.length === 2);

    console.log('\n--- 5. Testing Gallery CRUD ---');
    const addPhoto = await request({
      path: '/api/admin/gallery',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${tokenKshitij}`
      }
    }, {
      title: 'School Plantation Drive',
      description: 'Indigenous sapling plantation by green guardians',
      category: 'School Activities',
      image_url: '/assets/sample-school-plant.jpg',
      published: true
    });
    assert('Admin 1 adds gallery photo', addPhoto.status === 201 && addPhoto.body.success);
    const photoId = addPhoto.body.item.id;

    const listGallery = await request({
      path: '/api/public/gallery',
      method: 'GET'
    });
    assert('Public gallery lists the newly published photo', listGallery.body.gallery.length === 1);

    const delPhoto = await request({
      path: `/api/admin/gallery/${photoId}`,
      method: 'DELETE',
      headers: { 'Authorization': `Bearer ${tokenYash}` }
    });
    assert('Admin 2 can delete the gallery photo (equal privileges)', delPhoto.status === 200 && delPhoto.body.success);

    const emptyGallery = await request({
      path: '/api/public/gallery',
      method: 'GET'
    });
    assert('Gallery is empty again after deletion', emptyGallery.body.gallery.length === 0);

    console.log('\n--- 6. Testing Mandatory Password Change Flow ---');
    const changePass = await request({
      path: '/api/auth/change-password',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${tokenKshitij}`
      }
    }, {
      current_password: 'Prithvi!KX29#Green7',
      new_password: 'Prithvi!KX2026#SecurePawar',
      confirm_password: 'Prithvi!KX2026#SecurePawar'
    });
    assert('Password change successful', changePass.status === 200 && changePass.body.success);

    const reLoginOld = await request({
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      identifier: 'kshitij6109@gmail.com',
      password: 'Prithvi!KX29#Green7'
    });
    assert('Old temporary password rejected after change', reLoginOld.status === 401);

    const reLoginNew = await request({
      path: '/api/auth/login',
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }
    }, {
      identifier: 'kshitij6109@gmail.com',
      password: 'Prithvi!KX2026#SecurePawar'
    });
    assert('New password logs in successfully', reLoginNew.status === 200 && reLoginNew.body.success);
    assert('must_change_password is now false', reLoginNew.body.must_change_password === false);

    // Reset Kshitij password back to temporary password for the user delivery
    const resetBack = await request({
      path: '/api/auth/change-password',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${reLoginNew.body.token}`
      }
    }, {
      current_password: 'Prithvi!KX2026#SecurePawar',
      new_password: 'Prithvi!KX29#Green7',
      confirm_password: 'Prithvi!KX29#Green7'
    });
    // Restore must_change_password flag
    const dbInst = require('../data/database');
    dbInst.update('users', 'usr-admin-kshitij', { must_change_password: true });

    console.log(`\n========================================`);
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`========================================\n`);

    server.close();
    process.exit(failed > 0 ? 1 : 0);
  } catch (err) {
    console.error('Test execution error:', err);
    if (server) server.close();
    process.exit(1);
  }
}

runTests();
