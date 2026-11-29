const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../data/database');
const { generateToken, sanitizeUser, requireAuth } = require('../middleware/auth');

const router = express.Router();

// Temporary memory store for password reset tokens in demo mode
const resetTokens = new Map();

// POST /api/auth/register
router.post('/register', (req, res) => {
  try {
    const {
      role = 'citizen',
      full_name,
      email,
      mobile,
      password,
      confirm_password,
      // Citizen & General
      address,
      city,
      pincode,
      // Student specific
      school_name,
      class_grade,
      section,
      roll_no,
      student_id_code,
      parent_contact,
      // Parent specific
      child_school_name,
      child_name,
      relationship,
      // Teacher specific
      designation,
      teacher_id_code,
      // Organisation specific
      org_name,
      org_type,
      org_reg_no,
      authorized_rep_name
    } = req.body;

    const normalizedRole = role.toLowerCase();

    // Basic required check
    if (!full_name || !email || !mobile || !password) {
      return res.status(400).json({ success: false, message: 'Full name, email, mobile, and password are required.' });
    }

    if (password !== confirm_password) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    let cleanMobile = (mobile || '').replace(/\D/g, '');
    if (cleanMobile.length === 12 && cleanMobile.startsWith('91')) {
      cleanMobile = cleanMobile.substring(2);
    }
    if (cleanMobile.length === 11 && cleanMobile.startsWith('0')) {
      cleanMobile = cleanMobile.substring(1);
    }
    if (cleanMobile.length !== 10) {
      return res.status(400).json({ success: false, message: 'Please enter a valid 10-digit mobile number (e.g. 9826012345).' });
    }

    // Duplicate check
    const existingEmail = db.find('users', u => u.email.toLowerCase() === email.toLowerCase());
    if (existingEmail) {
      return res.status(409).json({ success: false, message: 'An account with this email address already exists. Please sign in instead.' });
    }

    const existingMobile = db.find('users', u => u.mobile.replace(/\D/g, '') === cleanMobile);
    if (existingMobile) {
      return res.status(409).json({ success: false, message: 'An account with this mobile number already exists. Please sign in instead.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const password_hash = bcrypt.hashSync(password, salt);

    let newUser = {
      full_name: full_name.trim(),
      email: email.trim().toLowerCase(),
      mobile: cleanMobile,
      password_hash,
      status: 'active',
      reward_points: 0,
      xp: 20,
      verified: true,
      created_at: new Date().toISOString()
    };

    if (normalizedRole === 'student') {
      const studentSchool = school_name || req.body.school || 'Kendriya Vidyalaya No. 1, Simrol';
      const studentClass = class_grade || req.body.class_name || req.body.class || 'Class 10A';
      const studentRoll = roll_no || req.body.roll_number || req.body.roll || '101';
      const studentCode = student_id_code || req.body.student_id;
      const studentParentContact = parent_contact || req.body.parent_mobile || cleanMobile;

      // Assign team randomly or round-robin among the 4 teams
      const teams = db.getAll('teams');
      const assignedTeam = teams[(db.filter('users', u => u.role === 'student').length) % teams.length] || teams[0];

      newUser = {
        ...newUser,
        role: 'student',
        address: address ? address.trim() : 'Campus Resident',
        city: city ? city.trim() : 'Indore',
        pincode: pincode ? pincode.replace(/\D/g, '') : '452020',
        school_name: studentSchool.trim(),
        school_id: 'sch-001',
        class_grade: studentClass.trim(),
        class_name: studentClass.trim(),
        section: (section || 'A').trim(),
        roll_no: studentRoll.trim(),
        roll_number: studentRoll.trim(),
        student_id_code: (studentCode || `KV-${Date.now().toString().slice(-4)}`).trim(),
        parent_contact: (studentParentContact || '').trim(),
        team_id: assignedTeam ? assignedTeam.id : 'team-a',
        team_name: assignedTeam ? assignedTeam.name : 'TEAM A – GREEN GUARDIANS',
        badges: ['Welcome Cadet', 'New Earth Guardian']
      };
    } else if (normalizedRole === 'parent') {
      const parentChildName = child_name || req.body.child_full_name || 'Student Cadet';
      const parentChildSchool = child_school_name || req.body.child_school || 'Kendriya Vidyalaya No. 1, Simrol';

      newUser = {
        ...newUser,
        role: 'parent',
        address: (address || 'Indore').trim(),
        city: (city || 'Indore').trim(),
        pincode: (pincode || '452001').replace(/\D/g, ''),
        child_school_name: parentChildSchool.trim(),
        child_name: parentChildName.trim(),
        relationship: (relationship || 'Parent/Guardian').trim()
      };
    } else if (normalizedRole === 'teacher') {
      const teacherSchool = school_name || req.body.school || 'Kendriya Vidyalaya No. 1, Simrol';
      const teacherDesig = designation || req.body.designation || 'Environmental Science Teacher';
      const teacherId = teacher_id_code || req.body.teacher_id || 'KV-TCH-01';

      newUser = {
        ...newUser,
        role: 'teacher',
        address: (address || 'Staff Quarters').trim(),
        city: (city || 'Indore').trim(),
        pincode: (pincode || '452020').replace(/\D/g, ''),
        school_name: teacherSchool.trim(),
        school_id: 'sch-001',
        designation: teacherDesig.trim(),
        teacher_id_code: (teacherId || '').trim(),
        approval_status: 'pending_approval',
        status: 'pending_approval'
      };
    } else if (normalizedRole === 'organisation' || normalizedRole === 'authority') {
      const organisationName = org_name || req.body.organisation_name || full_name;
      const organisationType = org_type || req.body.organisation_type || 'Municipal Corporation';
      const organisationRep = authorized_rep_name || req.body.representative_name || full_name;
      const organisationRegNo = org_reg_no || req.body.registration_number || 'REG-PENDING';

      // Infer category handled
      let category_handled = 'non-agri';
      if (organisationType.includes('Agricultural') || organisationType.includes('Gaushala')) category_handled = 'agri';
      else if (organisationType.includes('E-Waste')) category_handled = 'e-waste';

      newUser = {
        ...newUser,
        role: 'organisation',
        address: (address || 'Operating Depot').trim(),
        city: (city || 'Indore').trim(),
        pincode: (pincode || '452001').replace(/\D/g, ''),
        org_name: organisationName.trim(),
        org_type: organisationType.trim(),
        org_reg_no: (organisationRegNo || '').trim(),
        representative_name: organisationRep.trim(),
        authorized_rep_name: organisationRep.trim(),
        category_handled,
        approval_status: 'pending_approval',
        status: 'pending_approval',
        verified: false
      };
    } else {
      // Local User / Citizen
      const citAddress = (address || req.body.residential_address || 'Indore Residential').trim();
      const citCity = (city || 'Indore').trim();
      const citPincode = (pincode ? pincode.replace(/\D/g, '') : '452010') || '452010';
      newUser = {
        ...newUser,
        role: 'citizen',
        address: citAddress,
        city: citCity,
        pincode: citPincode
      };
    }

    const created = db.insert('users', newUser);

    // If parent registered, try linking to existing student by name
    if (newUser.role === 'parent' && newUser.child_name) {
      const matchedStudent = db.find('users', u => u.role === 'student' && u.full_name.toLowerCase().includes(newUser.child_name.toLowerCase()));
      db.insert('parent_student_links', {
        parent_id: created.id,
        student_id: matchedStudent ? matchedStudent.id : null,
        student_name: newUser.child_name,
        school_name: newUser.child_school_name,
        relationship: newUser.relationship,
        status: matchedStudent ? 'verified' : 'pending_verification'
      });
    }

    // If organisation registered, create a record in authorities table (pending approval)
    if (newUser.role === 'organisation') {
      db.insert('authorities', {
        user_id: created.id,
        name: newUser.org_name,
        category_handled: newUser.category_handled,
        org_type: newUser.org_type,
        contact_person: newUser.authorized_rep_name,
        phone: created.mobile,
        email: created.email,
        service_areas: [created.pincode || 'All PIN Codes'],
        status: 'pending_approval'
      });
    }

    // Record registration XP
    db.insert('xp_transactions', {
      user_id: created.id,
      request_id: null,
      xp: 20,
      reason: `Account registration and profile verification bonus (${created.role})`
    });

    db.addNotification(
      created.id,
      'Welcome to Project Prithvi!',
      newUser.approval_status === 'pending'
        ? `Your ${newUser.role} account has been registered and is pending administrator review.`
        : 'Your account is active! Explore your dashboard and participate in our environmental mission.',
      'welcome'
    );

    db.audit(created.id, created.full_name, 'USER_REGISTER', `New user registered as ${created.role} (${created.email})`);

    const safeUser = sanitizeUser(created);
    const token = generateToken(created);

    return res.status(201).json({
      success: true,
      message: newUser.approval_status === 'pending'
        ? 'Account registered successfully! An administrator will review and approve your account shortly.'
        : 'Account created successfully! Welcome to Project Prithvi.',
      token,
      user: safeUser
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error during registration.' });
  }
});

// POST /api/auth/login
router.post('/login', (req, res) => {
  try {
    const { identifier, password, remember_me } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email or mobile and password.' });
    }

    const cleanInput = identifier.trim().toLowerCase();
    const cleanDigits = cleanInput.replace(/\D/g, '');

    const user = db.find('users', u => {
      if (u.email.toLowerCase() === cleanInput) return true;
      if (cleanDigits.length === 10 && u.mobile.replace(/\D/g, '') === cleanDigits) return true;
      return false;
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials. User not found.' });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ success: false, message: 'Your account has been suspended by an administrator.' });
    }

    const match = bcrypt.compareSync(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Incorrect password. Please try again.' });
    }

    const token = generateToken(user);
    const safeUser = sanitizeUser(user);

    db.audit(user.id, user.full_name, 'USER_LOGIN', `Logged in via ${identifier}`);

    return res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: safeUser,
      remember_me: !!remember_me
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error during login.' });
  }
});

// POST /api/auth/demo-switch (Instant role switcher in Demo Mode)
router.post('/demo-switch', (req, res) => {
  try {
    const { identifier } = req.body;
    if (!identifier) {
      return res.status(400).json({ success: false, message: 'Identifier required.' });
    }
    const cleanInput = identifier.trim().toLowerCase();
    const cleanDigits = cleanInput.replace(/\D/g, '');

    const user = db.find('users', u => {
      if (u.email.toLowerCase() === cleanInput) return true;
      if (cleanDigits.length === 10 && u.mobile.replace(/\D/g, '') === cleanDigits) return true;
      return false;
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const token = generateToken(user);
    const safeUser = sanitizeUser(user);
    db.audit(user.id, user.full_name, 'DEMO_SWITCH', `Switched to ${user.full_name} (${user.role})`);

    return res.json({
      success: true,
      message: `Switched to ${user.full_name} (${user.role})`,
      token,
      user: safeUser
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Error during demo switch' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  const freshUser = db.getById('users', req.user.id);
  if (!freshUser) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  return res.json({
    success: true,
    user: sanitizeUser(freshUser)
  });
});

// POST /api/auth/forgot-password
router.post('/forgot-password', (req, res) => {
  const { identifier } = req.body;
  if (!identifier) {
    return res.status(400).json({ success: false, message: 'Please enter your registered email or mobile number.' });
  }

  const clean = identifier.trim().toLowerCase();
  const digits = clean.replace(/\D/g, '');

  const user = db.find('users', u => u.email.toLowerCase() === clean || (digits.length === 10 && u.mobile === digits));

  if (!user) {
    return res.status(404).json({ success: false, message: 'No registered account found with that email or mobile.' });
  }

  // Generate 6-digit OTP code for demo reset
  const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
  resetTokens.set(clean, { code: resetCode, userId: user.id, expires: Date.now() + 15 * 60 * 1000 });

  db.audit(user.id, user.full_name, 'FORGOT_PASSWORD_REQUEST', `Reset code generated for ${identifier}`);

  return res.json({
    success: true,
    message: 'Password reset code generated.',
    demo_otp: resetCode,
    hint: `[DEMO MODE] Use verification code ${resetCode} to complete your password reset.`
  });
});

// POST /api/auth/reset-password
router.post('/reset-password', (req, res) => {
  const { identifier, reset_code, new_password, confirm_password } = req.body;

  if (!identifier || !reset_code || !new_password) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({ success: false, message: 'Passwords do not match.' });
  }

  if (new_password.length < 6) {
    return res.status(400).json({ success: false, message: 'New password must be at least 6 characters.' });
  }

  const clean = identifier.trim().toLowerCase();
  const tokenRecord = resetTokens.get(clean);

  if (!tokenRecord || tokenRecord.code !== reset_code.trim()) {
    return res.status(400).json({ success: false, message: 'Invalid or expired password reset verification code.' });
  }

  if (Date.now() > tokenRecord.expires) {
    resetTokens.delete(clean);
    return res.status(400).json({ success: false, message: 'Reset code has expired. Please request a new one.' });
  }

  const salt = bcrypt.genSaltSync(10);
  const password_hash = bcrypt.hashSync(new_password, salt);

  db.update('users', tokenRecord.userId, { password_hash });
  resetTokens.delete(clean);

  const updatedUser = db.getById('users', tokenRecord.userId);
  db.audit(updatedUser.id, updatedUser.full_name, 'PASSWORD_RESET_SUCCESS', 'Password updated successfully');

  return res.json({
    success: true,
    message: 'Password has been reset successfully. You can now log in with your new password.'
  });
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, (req, res) => {
  const { full_name, mobile, address, city, pincode } = req.body;

  const updates = {};
  if (full_name) updates.full_name = full_name.trim();
  if (mobile) updates.mobile = mobile.replace(/\D/g, '');
  if (address) updates.address = address.trim();
  if (city) updates.city = city.trim();
  if (pincode) updates.pincode = pincode.replace(/\D/g, '');

  const updated = db.update('users', req.user.id, updates);

  return res.json({
    success: true,
    message: 'Profile updated successfully.',
    user: sanitizeUser(updated)
  });
});

module.exports = router;
