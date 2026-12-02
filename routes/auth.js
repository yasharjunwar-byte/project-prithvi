/**
 * routes/auth.js - Project Prithvi Authentication, Registration & Security API
 * Implements rate limiting, secure password hashing, role enforcement, and mandatory first-login password change.
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const db = require('../data/database');
const { generateToken, sanitizeUser, requireAuth } = require('../middleware/auth');

const router = express.Router();

// Rate limiter memory store: IP/identifier -> { count, firstAttempt }
const loginAttempts = new Map();
const MAX_ATTEMPTS = 10;
const WINDOW_MS = 15 * 60 * 1000; // 15 minutes

function checkRateLimit(key) {
  const now = Date.now();
  const record = loginAttempts.get(key);
  if (!record) {
    loginAttempts.set(key, { count: 1, firstAttempt: now });
    return true;
  }
  if (now - record.firstAttempt > WINDOW_MS) {
    loginAttempts.set(key, { count: 1, firstAttempt: now });
    return true;
  }
  record.count += 1;
  if (record.count > MAX_ATTEMPTS) {
    return false;
  }
  return true;
}

function resetRateLimit(key) {
  loginAttempts.delete(key);
}

// Temporary memory store for password reset tokens
const resetTokens = new Map();

// ==========================================
// 1. PUBLIC REGISTRATION (Role Restricted)
// ==========================================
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
      class_name,
      section,
      roll_no,
      roll_number,
      student_id_code,
      student_id,
      parent_contact,
      // Parent specific
      child_school_name,
      child_school,
      child_name,
      relationship,
      // Teacher specific
      designation,
      teacher_id_code,
      teacher_id,
      // Organisation specific
      org_name,
      org_type,
      org_reg_no,
      authorized_rep_name,
      representative_name
    } = req.body;

    const normalizedRole = (role || 'citizen').toLowerCase().trim();

    // Security Safeguard: Prevent ordinary users from registering as administrators
    if (['admin', 'super_admin', 'superadministrator', 'administrator'].includes(normalizedRole)) {
      return res.status(403).json({
        success: false,
        message: 'Security policy restriction: Administrator accounts cannot be created via public registration.'
      });
    }

    if (!full_name || !email || !mobile || !password) {
      return res.status(400).json({ success: false, message: 'Full name, email, mobile, and password are required.' });
    }

    if (password !== confirm_password) {
      return res.status(400).json({ success: false, message: 'Passwords do not match.' });
    }

    if (password.length < 8) {
      return res.status(400).json({ success: false, message: 'Password must be at least 8 characters long.' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ success: false, message: 'Please provide a valid email address.' });
    }

    let cleanMobile = (mobile || '').replace(/\D/g, '');
    if (cleanMobile.length === 12 && cleanMobile.startsWith('91')) cleanMobile = cleanMobile.substring(2);
    if (cleanMobile.length === 11 && cleanMobile.startsWith('0')) cleanMobile = cleanMobile.substring(1);
    if (cleanMobile.length < 10) {
      return res.status(400).json({ success: false, message: 'Please provide a valid 10-digit mobile number.' });
    }

    const existingEmail = db.find('users', u => u.email.toLowerCase() === email.toLowerCase().trim());
    if (existingEmail) {
      return res.status(400).json({ success: false, message: 'An account with this email address already exists.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const password_hash = bcrypt.hashSync(password, salt);
    const settings = db.getSettings();
    const regXp = (settings.xp_rates && settings.xp_rates.registration !== undefined)
      ? Number(settings.xp_rates.registration)
      : 20;

    let newUser = {
      full_name: full_name.trim(),
      email: email.toLowerCase().trim(),
      mobile: cleanMobile,
      password_hash,
      status: 'active',
      approval_status: 'approved',
      reward_points: 0,
      xp: regXp, // Initial welcome bonus from admin settings
      verified: true,
      must_change_password: false,
      created_at: new Date().toISOString()
    };

    if (normalizedRole === 'student') {
      const resolvedClass = (class_grade || class_name || 'Class 10').trim();
      const resolvedRoll = (roll_no || roll_number || '').trim();
      const resolvedStuId = (student_id_code || student_id || '').trim();
      newUser = {
        ...newUser,
        role: 'student',
        address: (address || 'Student Resident').trim(),
        city: (city || 'Balaghat').trim(),
        pincode: (pincode || '481001').replace(/\D/g, ''),
        school_name: (school_name || 'PM SHRI Kendriya Vidyalaya Balaghat').trim(),
        class_grade: resolvedClass,
        class_name: resolvedClass,
        section: (section || 'A').trim(),
        roll_no: resolvedRoll,
        roll_number: resolvedRoll,
        student_id_code: resolvedStuId,
        parent_contact: (parent_contact || '').replace(/\D/g, ''),
        badges: ['New Earth Cadet']
      };
    } else if (normalizedRole === 'parent') {
      const resolvedChildSchool = (child_school_name || child_school || school_name || 'PM SHRI Kendriya Vidyalaya Balaghat').trim();
      newUser = {
        ...newUser,
        role: 'parent',
        address: (address || 'Parent Residence').trim(),
        city: (city || 'Balaghat').trim(),
        pincode: (pincode || '481001').replace(/\D/g, ''),
        child_school_name: resolvedChildSchool,
        child_name: (child_name || '').trim(),
        relationship: (relationship || 'Parent').trim(),
        approval_status: 'pending_approval',
        status: 'pending_approval',
        verified: false
      };
    } else if (normalizedRole === 'teacher' || normalizedRole === 'school') {
      const resolvedTeacherId = (teacher_id_code || teacher_id || '').trim();
      newUser = {
        ...newUser,
        role: 'teacher',
        address: (address || 'School Campus').trim(),
        city: (city || 'Balaghat').trim(),
        pincode: (pincode || '481001').replace(/\D/g, ''),
        school_name: (school_name || 'PM SHRI Kendriya Vidyalaya Balaghat').trim(),
        designation: (designation || 'Environmental Educator').trim(),
        teacher_id_code: resolvedTeacherId,
        teacher_id: resolvedTeacherId,
        approval_status: 'pending_approval',
        status: 'pending_approval',
        verified: false
      };
    } else if (normalizedRole === 'organisation' || normalizedRole === 'authority') {
      const organisationName = org_name || req.body.organisation_name || full_name;
      const organisationType = org_type || req.body.organisation_type || 'Waste Management Agency';
      const organisationRegNo = org_reg_no || req.body.organisation_reg_no || '';
      const organisationRep = authorized_rep_name || representative_name || req.body.authorized_rep_name || full_name;

      let category_handled = 'non-agri';
      if (organisationType.includes('Gaushala') || organisationType.includes('Agri')) category_handled = 'agri';
      else if (organisationType.includes('E-Waste')) category_handled = 'e-waste';
      else if (organisationType.includes('Other')) category_handled = 'other';

      newUser = {
        ...newUser,
        role: 'organisation',
        address: (address || 'Operating Zone').trim(),
        city: (city || 'Balaghat').trim(),
        pincode: (pincode || '481001').replace(/\D/g, ''),
        org_name: organisationName.trim(),
        org_type: organisationType.trim(),
        org_reg_no: organisationRegNo.trim(),
        representative_name: organisationRep.trim(),
        authorized_rep_name: organisationRep.trim(),
        category_handled,
        approval_status: 'pending_approval',
        status: 'pending_approval',
        verified: false
      };
    } else {
      // Local User / Citizen
      newUser = {
        ...newUser,
        role: 'citizen',
        address: (address || req.body.residential_address || 'Resident Address').trim(),
        city: (city || 'Balaghat').trim(),
        pincode: (pincode || '481001').replace(/\D/g, '')
      };
    }

    const created = db.insert('users', newUser);

    // If organisation, create pending authority entry
    if (newUser.role === 'organisation') {
      db.insert('authorities', {
        user_id: created.id,
        name: newUser.org_name,
        category_handled: newUser.category_handled,
        org_type: newUser.org_type,
        org_reg_no: newUser.org_reg_no || '',
        contact_person: newUser.authorized_rep_name,
        phone: created.mobile,
        email: created.email,
        service_areas: [created.pincode || 'All PIN Codes'],
        status: 'pending_approval'
      });
    }

    // If parent, create pending parent-student verification link
    if (newUser.role === 'parent') {
      const matchedStudent = newUser.child_name
        ? db.find('users', u => u.role === 'student' && (u.full_name || '').toLowerCase() === newUser.child_name.toLowerCase())
        : null;
      db.insert('parent_student_links', {
        id: 'lnk-' + Date.now().toString().slice(-6),
        parent_id: created.id,
        parent_name: created.full_name,
        parent_email: created.email,
        student_id: matchedStudent ? matchedStudent.id : null,
        student_name: newUser.child_name || 'To be assigned',
        school_name: newUser.child_school_name,
        relationship: newUser.relationship || 'Parent',
        status: 'pending_approval',
        created_at: new Date().toISOString()
      });
    }

    // Notify all active Super Admins whenever an approval request arrives
    if (newUser.approval_status === 'pending_approval') {
      const admins = db.filter('users', u => u.role === 'admin' && u.status === 'active');
      const applicantLabel = newUser.org_name || newUser.full_name;
      admins.forEach(adm => {
        db.addNotification(
          adm.id,
          `New ${newUser.role.toUpperCase()} Approval Request`,
          `${applicantLabel} (${newUser.email}) has registered as ${newUser.role} and awaits administrator approval.`,
          'approval',
          created.id
        );
      });
    }

    const token = generateToken(created);
    const safeUser = sanitizeUser(created);

    db.audit(created.id, created.full_name, 'USER_REGISTERED', `Registered new account (${created.role})`);

    return res.status(201).json({
      success: true,
      message: newUser.approval_status === 'pending_approval'
        ? 'Account registered successfully! An administrator will review and approve your credentials shortly.'
        : 'Welcome to Project Prithvi! Your account is active.',
      token,
      user: safeUser
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error during registration.' });
  }
});

// ==========================================
// 2. SECURE LOGIN WITH RATE LIMITING
// ==========================================
router.post('/login', (req, res) => {
  try {
    const { identifier, password, remember_me } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({ success: false, message: 'Please provide email or mobile and password.' });
    }

    const ip = req.ip || req.connection.remoteAddress || '127.0.0.1';
    const rateKey = `${ip}_${identifier.trim().toLowerCase()}`;

    if (!checkRateLimit(rateKey)) {
      return res.status(429).json({
        success: false,
        message: 'Too many failed login attempts. Please wait 15 minutes before trying again.'
      });
    }

    const cleanInput = identifier.trim().toLowerCase();
    const cleanDigits = cleanInput.replace(/\D/g, '');

    const user = db.find('users', u => {
      if (u.email && u.email.toLowerCase() === cleanInput) return true;
      if (cleanDigits.length === 10 && u.mobile && u.mobile.replace(/\D/g, '') === cleanDigits) return true;
      return false;
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid credentials. User not found.' });
    }

    if (user.status === 'suspended') {
      return res.status(403).json({ success: false, message: 'Your account has been suspended by an administrator.' });
    }

    if (user.status === 'rejected') {
      return res.status(403).json({
        success: false,
        message: `Your account registration was declined by an administrator.${user.rejected_reason ? ' Reason: ' + user.rejected_reason : ''}`
      });
    }

    const match = bcrypt.compareSync(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Incorrect password. Please try again.' });
    }

    // Reset rate limit on successful authentication
    resetRateLimit(rateKey);

    const token = generateToken(user);
    const safeUser = sanitizeUser(user);

    db.audit(user.id, user.full_name, 'USER_LOGIN', `Logged in via ${identifier}`);

    return res.json({
      success: true,
      message: 'Login successful.',
      token,
      user: safeUser,
      must_change_password: !!user.must_change_password,
      remember_me: !!remember_me
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error during login.' });
  }
});

// ==========================================
// 3. MANDATORY / SELF PASSWORD CHANGE
// ==========================================
router.post('/change-password', requireAuth, (req, res) => {
  try {
    const { current_password, new_password, confirm_password } = req.body;

    if (!current_password || !new_password || !confirm_password) {
      return res.status(400).json({ success: false, message: 'Current password, new password, and confirmation are required.' });
    }

    if (new_password !== confirm_password) {
      return res.status(400).json({ success: false, message: 'New password and confirmation do not match.' });
    }

    if (new_password.length < 8) {
      return res.status(400).json({ success: false, message: 'New password must be at least 8 characters long.' });
    }

    const user = db.getById('users', req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User account not found.' });
    }

    const match = bcrypt.compareSync(current_password, user.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Current temporary password is incorrect.' });
    }

    if (current_password === new_password) {
      return res.status(400).json({ success: false, message: 'New password must be different from current password.' });
    }

    const salt = bcrypt.genSaltSync(10);
    const newHash = bcrypt.hashSync(new_password, salt);

    const updated = db.update('users', user.id, {
      password_hash: newHash,
      must_change_password: false,
      updated_at: new Date().toISOString()
    });

    db.audit(user.id, user.full_name, 'PASSWORD_CHANGE_SUCCESS', 'Account password successfully updated.');

    return res.json({
      success: true,
      message: 'Your password has been changed successfully. Your account is fully secured.',
      user: sanitizeUser(updated)
    });
  } catch (err) {
    console.error('Password change error:', err);
    return res.status(500).json({ success: false, message: 'Internal server error while changing password.' });
  }
});

// ==========================================
// 4. CURRENT AUTHENTICATED USER
// ==========================================
router.get('/me', requireAuth, (req, res) => {
  const freshUser = db.getById('users', req.user.id);
  if (!freshUser) {
    return res.status(404).json({ success: false, message: 'User not found.' });
  }
  return res.json({
    success: true,
    user: sanitizeUser(freshUser),
    must_change_password: !!freshUser.must_change_password
  });
});

// ==========================================
// 5. PASSWORD RESET (FORGOT PASSWORD)
// ==========================================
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

  const resetCode = Math.floor(100000 + Math.random() * 900000).toString();
  resetTokens.set(clean, { code: resetCode, userId: user.id, expires: Date.now() + 15 * 60 * 1000 });

  db.audit(user.id, user.full_name, 'FORGOT_PASSWORD_REQUEST', `Reset code generated for ${identifier}`);

  return res.json({
    success: true,
    message: 'Password reset code generated and sent to registered contact.',
    demo_otp: resetCode,
    hint: `Verification code: ${resetCode} (valid for 15 minutes).`
  });
});

router.post('/reset-password', (req, res) => {
  const { identifier, reset_code, new_password, confirm_password } = req.body;

  if (!identifier || !reset_code || !new_password) {
    return res.status(400).json({ success: false, message: 'All fields are required.' });
  }

  if (new_password !== confirm_password) {
    return res.status(400).json({ success: false, message: 'Passwords do not match.' });
  }

  if (new_password.length < 8) {
    return res.status(400).json({ success: false, message: 'New password must be at least 8 characters.' });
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

  db.update('users', tokenRecord.userId, { password_hash, must_change_password: false });
  resetTokens.delete(clean);

  const updatedUser = db.getById('users', tokenRecord.userId);
  db.audit(updatedUser.id, updatedUser.full_name, 'PASSWORD_RESET_SUCCESS', 'Password updated successfully');

  return res.json({
    success: true,
    message: 'Password has been reset successfully. You can now log in with your new password.'
  });
});

// ==========================================
// 6. PROFILE UPDATE
// ==========================================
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
