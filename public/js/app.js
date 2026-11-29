/**
 * PROJECT PRITHVI — CORE CLIENT-SIDE APPLICATION SCRIPT
 * Comprehensive multi-role logic for Citizen, Authority, School & Admin.
 */

const STATE = {
  token: localStorage.getItem('prithvi_token') || null,
  user: null,
  activeTab: 'overview',
  categories: [],
  selectedCategory: 'cat-non-agri',
  selectedRedeemProduct: null
};

// ============================================================================
// API CLIENT UTILITIES
// ============================================================================

async function api(path, options = {}) {
  const headers = { ...options.headers };
  if (STATE.token) {
    headers['Authorization'] = `Bearer ${STATE.token}`;
  }
  if (!(options.body instanceof FormData) && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  try {
    const res = await fetch(path, { ...options, headers });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || `Request failed with status ${res.status}`);
    }
    return data;
  } catch (err) {
    console.error(`API Error on ${path}:`, err);
    throw err;
  }
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.innerHTML = `
    <span style="font-size:1.2rem;">${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span>
    <div style="font-size:0.88rem; flex:1;">${message}</div>
    <button onclick="this.parentElement.remove()" style="font-size:1rem; opacity:0.6;">✕</button>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.remove();
  }, 4500);
}

// ============================================================================
// INITIALIZATION & AUTH STATE
// ============================================================================

function getRoleHomeTab(role) {
  const r = (role || '').toLowerCase();
  if (r === 'student') return 'student-dash';
  if (r === 'parent') return 'parent-dash';
  if (r === 'teacher' || r === 'school') return 'school-dash';
  if (r === 'organisation' || r === 'authority') return 'authority-dash';
  if (r === 'admin') return 'admin-panel';
  return 'overview';
}

document.addEventListener('DOMContentLoaded', async () => {
  initTheme();
  initDefaultDate();

  if (STATE.token) {
    try {
      const data = await api('/api/auth/me');
      STATE.user = data.user;
      showAppShell();
      updateUserUI();
      const homeTab = getRoleHomeTab(data.user.role);
      switchTab(homeTab);
      loadNotifications();
    } catch (e) {
      console.warn('Session expired, clearing token');
      localStorage.removeItem('prithvi_token');
      STATE.token = null;
      showLandingPage();
    }
  } else {
    showLandingPage();
  }
});

function initTheme() {
  const saved = localStorage.getItem('prithvi_theme') || 'dark';
  document.documentElement.setAttribute('data-theme', saved);
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('prithvi_theme', next);
}

function toggleSidebar() {
  const sb = document.getElementById('app-sidebar');
  if (sb) sb.classList.toggle('open');
}

function initDefaultDate() {
  const dateInput = document.getElementById('input-waste-date');
  if (dateInput) {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    dateInput.value = tomorrow.toISOString().split('T')[0];
  }
}

function showLandingPage() {
  document.getElementById('view-landing').style.display = 'block';
  document.getElementById('view-app').style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function showAppShell() {
  document.getElementById('view-landing').style.display = 'none';
  document.getElementById('view-app').style.display = 'flex';
}

function updateUserUI() {
  if (!STATE.user) return;
  const u = STATE.user;

  // Sidebar info
  const nameEl = document.getElementById('sidebar-user-name');
  if (nameEl) nameEl.textContent = u.full_name;

  const roleEl = document.getElementById('sidebar-user-role');
  if (roleEl) roleEl.textContent = (u.org_type || u.role || 'USER').toUpperCase();

  const avatarEl = document.getElementById('sidebar-user-avatar');
  if (avatarEl) avatarEl.textContent = u.full_name ? u.full_name[0].toUpperCase() : 'U';

  const roleBadge = document.getElementById('sidebar-role-badge');
  if (roleBadge) {
    const r = (u.role || '').toLowerCase();
    roleBadge.textContent = r === 'admin' ? 'ADMIN CONSOLE' :
                            (r === 'organisation' || r === 'authority') ? 'ORGANISATION' :
                            (r === 'teacher' || r === 'school') ? 'TEACHER CONSOLE' :
                            r === 'parent' ? 'PARENT PORTAL' :
                            r === 'student' ? 'STUDENT CADET' : 'CITIZEN PORTAL';
  }

  // Topbar Points & XP
  const topPoints = document.getElementById('topbar-reward-points');
  if (topPoints) topPoints.textContent = u.reward_points || 0;

  const topXpVal = document.getElementById('topbar-xp-val');
  if (topXpVal) topXpVal.textContent = `${u.xp || 0} XP`;

  const topXpBadge = document.getElementById('topbar-xp-badge');
  if (topXpBadge && u.xp_level) {
    topXpBadge.textContent = u.xp_level.level;
    topXpBadge.style.color = u.xp_level.color;
  }

  const topXpFill = document.getElementById('topbar-xp-fill');
  if (topXpFill && u.xp_level) {
    topXpFill.style.width = `${u.xp_level.progress}%`;
  }

  // Dashboard Overview
  const dashName = document.getElementById('dash-user-name');
  if (dashName) dashName.textContent = u.full_name.split(' ')[0];

  const cardPoints = document.getElementById('card-stat-points');
  if (cardPoints) cardPoints.textContent = u.reward_points || 0;

  const cardXp = document.getElementById('card-stat-xp');
  if (cardXp) cardXp.textContent = u.xp || 0;

  const cardLevel = document.getElementById('card-stat-level');
  if (cardLevel && u.xp_level) cardLevel.textContent = u.xp_level.level;

  // Render role-specific sidebar navigation
  renderRoleSidebar(u);

  // Fill Profile Form
  const profName = document.getElementById('prof-name');
  if (profName) profName.value = u.full_name || '';

  const profEmail = document.getElementById('prof-email');
  if (profEmail) profEmail.value = u.email || '';

  const profMobile = document.getElementById('prof-mobile');
  if (profMobile) profMobile.value = u.mobile || '';

  const profAddress = document.getElementById('prof-address');
  if (profAddress) profAddress.value = u.address || '';

  const profCity = document.getElementById('prof-city');
  if (profCity) profCity.value = u.city || '';

  const profPin = document.getElementById('prof-pincode');
  if (profPin) profPin.value = u.pincode || '';

  // Fill Waste Form defaults
  const wasteAddress = document.getElementById('input-waste-address');
  if (wasteAddress && !wasteAddress.value) wasteAddress.value = u.address || '';

  const wasteCity = document.getElementById('input-waste-city');
  if (wasteCity && !wasteCity.value) wasteCity.value = u.city || 'Indore';

  const wastePin = document.getElementById('input-waste-pincode');
  if (wastePin && !wastePin.value) wastePin.value = u.pincode || '';
}

function renderRoleSidebar(user) {
  const nav = document.getElementById('sidebar-dynamic-nav');
  if (!nav || !user) return;

  const role = (user.role || 'citizen').toLowerCase();
  let html = '';

  if (role === 'student') {
    html = `
      <div class="nav-section-title">STUDENT VIDYALAYA</div>
      <div class="nav-item ${STATE.activeTab === 'student-dash' ? 'active' : ''}" onclick="switchTab('student-dash')">
        <span class="nav-icon">🎓</span>
        <span>My Dashboard</span>
      </div>
      <div class="nav-item" onclick="openStudentActivityModal()">
        <span class="nav-icon">📸</span>
        <span>Submit Task Evidence</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'school-dash' ? 'active' : ''}" onclick="switchTab('school-dash')">
        <span class="nav-icon">🏆</span>
        <span>School Standings</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'leaderboard' ? 'active' : ''}" onclick="switchTab('leaderboard')">
        <span class="nav-icon">🥇</span>
        <span>Leaderboard</span>
      </div>
      <div class="nav-section-title">ACCOUNT</div>
      <div class="nav-item ${STATE.activeTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">
        <span class="nav-icon">👤</span>
        <span>My Profile</span>
      </div>
      <div class="nav-item" onclick="logoutUser()">
        <span class="nav-icon">🚪</span>
        <span>Logout</span>
      </div>
    `;
  } else if (role === 'parent') {
    html = `
      <div class="nav-section-title">PARENT PORTAL</div>
      <div class="nav-item ${STATE.activeTab === 'parent-dash' ? 'active' : ''}" onclick="switchTab('parent-dash')">
        <span class="nav-icon">👨‍👩‍👧</span>
        <span>Parent Dashboard</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'school-dash' ? 'active' : ''}" onclick="switchTab('school-dash')">
        <span class="nav-icon">🏆</span>
        <span>School Challenges</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'leaderboard' ? 'active' : ''}" onclick="switchTab('leaderboard')">
        <span class="nav-icon">🥇</span>
        <span>Leaderboard</span>
      </div>
      <div class="nav-section-title">COMMUNITY REWARDS</div>
      <div class="nav-item ${STATE.activeTab === 'rewards-store' ? 'active' : ''}" onclick="switchTab('rewards-store')">
        <span class="nav-icon">🎁</span>
        <span>Eco Rewards Store</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'submit-waste' ? 'active' : ''}" onclick="switchTab('submit-waste')">
        <span class="nav-icon">♻️</span>
        <span>Submit Waste</span>
      </div>
      <div class="nav-section-title">ACCOUNT</div>
      <div class="nav-item ${STATE.activeTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">
        <span class="nav-icon">👤</span>
        <span>My Profile</span>
      </div>
      <div class="nav-item" onclick="logoutUser()">
        <span class="nav-icon">🚪</span>
        <span>Logout</span>
      </div>
    `;
  } else if (role === 'teacher' || role === 'school') {
    html = `
      <div class="nav-section-title">VIDYALAYA CONSOLE</div>
      <div class="nav-item ${STATE.activeTab === 'school-dash' ? 'active' : ''}" onclick="switchTab('school-dash'); switchTeacherTab('standings');">
        <span class="nav-icon">🏫</span>
        <span>School Standings</span>
      </div>
      <div class="nav-item" onclick="switchTab('school-dash'); switchTeacherTab('review');">
        <span class="nav-icon">📋</span>
        <span>Review Submissions</span>
      </div>
      <div class="nav-item" onclick="switchTab('school-dash'); switchTeacherTab('rotation');">
        <span class="nav-icon">🔄</span>
        <span>Rotation Matrix</span>
      </div>
      <div class="nav-item" onclick="switchTab('school-dash'); switchTeacherTab('roster');">
        <span class="nav-icon">👥</span>
        <span>Student Roster</span>
      </div>
      <div class="nav-item" onclick="openEvaluateModal()">
        <span class="nav-icon">✍️</span>
        <span>Evaluate Teams (100 pts)</span>
      </div>
      <div class="nav-item" onclick="viewChampionCertificate()">
        <span class="nav-icon">🏆</span>
        <span>Champion Certificate</span>
      </div>
      <div class="nav-section-title">ACCOUNT</div>
      <div class="nav-item ${STATE.activeTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">
        <span class="nav-icon">👤</span>
        <span>My Profile</span>
      </div>
      <div class="nav-item" onclick="logoutUser()">
        <span class="nav-icon">🚪</span>
        <span>Logout</span>
      </div>
    `;
  } else if (role === 'organisation' || role === 'authority') {
    html = `
      <div class="nav-section-title">ORGANISATION OPERATIONS</div>
      <div class="nav-item ${STATE.activeTab === 'authority-dash' ? 'active' : ''}" onclick="switchTab('authority-dash')">
        <span class="nav-icon">🏢</span>
        <span>Operations Console</span>
      </div>
      <div class="nav-item" onclick="switchTab('authority-dash'); document.getElementById('auth-filter-status').value='Submitted'; loadAuthorityRequests();">
        <span class="nav-icon">📥</span>
        <span>Incoming Requests</span>
      </div>
      <div class="nav-item" onclick="switchTab('authority-dash'); document.getElementById('auth-filter-status').value='Verified'; loadAuthorityRequests();">
        <span class="nav-icon">⚖️</span>
        <span>Verified Weigh-ins</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'impact' ? 'active' : ''}" onclick="switchTab('impact')">
        <span class="nav-icon">📊</span>
        <span>Environmental Analytics</span>
      </div>
      <div class="nav-section-title">ACCOUNT</div>
      <div class="nav-item ${STATE.activeTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">
        <span class="nav-icon">📍</span>
        <span>Service Area & Profile</span>
      </div>
      <div class="nav-item" onclick="logoutUser()">
        <span class="nav-icon">🚪</span>
        <span>Logout</span>
      </div>
    `;
  } else if (role === 'admin') {
    html = `
      <div class="nav-section-title">MASTER GOVERNANCE</div>
      <div class="nav-item ${STATE.activeTab === 'admin-panel' ? 'active' : ''}" onclick="switchTab('admin-panel')">
        <span class="nav-icon">🛡️</span>
        <span>Admin Master Panel</span>
      </div>
      <div class="nav-item" onclick="switchTab('admin-panel'); switchAdminSubtab('approvals');">
        <span class="nav-icon">⏳</span>
        <span>Pending Approvals</span>
      </div>
      <div class="nav-item" onclick="switchTab('admin-panel'); switchAdminSubtab('users');">
        <span class="nav-icon">👥</span>
        <span>All Users (5 Roles)</span>
      </div>
      <div class="nav-item" onclick="switchTab('admin-panel'); switchAdminSubtab('links');">
        <span class="nav-icon">👨‍👩‍👧</span>
        <span>Parent-Student Links</span>
      </div>
      <div class="nav-item" onclick="switchTab('admin-panel'); switchAdminSubtab('authorities');">
        <span class="nav-icon">🏢</span>
        <span>Collection Partners</span>
      </div>
      <div class="nav-item" onclick="switchTab('admin-panel'); switchAdminSubtab('settings');">
        <span class="nav-icon">⚙️</span>
        <span>Points & XP Rates</span>
      </div>
      <div class="nav-item" onclick="switchTab('admin-panel'); switchAdminSubtab('audit');">
        <span class="nav-icon">📜</span>
        <span>Audit Logs</span>
      </div>
      <div class="nav-section-title">EXPLORE STAKEHOLDERS</div>
      <div class="nav-item ${STATE.activeTab === 'student-dash' ? 'active' : ''}" onclick="switchTab('student-dash')">
        <span class="nav-icon">🎓</span>
        <span>Student Portal</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'parent-dash' ? 'active' : ''}" onclick="switchTab('parent-dash')">
        <span class="nav-icon">👨‍👩‍👧</span>
        <span>Parent Portal</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'school-dash' ? 'active' : ''}" onclick="switchTab('school-dash')">
        <span class="nav-icon">🏫</span>
        <span>Vidyalaya Console</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'authority-dash' ? 'active' : ''}" onclick="switchTab('authority-dash')">
        <span class="nav-icon">🏢</span>
        <span>Authority Portal</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'overview' ? 'active' : ''}" onclick="switchTab('overview')">
        <span class="nav-icon">👤</span>
        <span>Citizen Dashboard</span>
      </div>
      <div class="nav-section-title">ACCOUNT</div>
      <div class="nav-item ${STATE.activeTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">
        <span class="nav-icon">👤</span>
        <span>Profile & Settings</span>
      </div>
      <div class="nav-item" onclick="logoutUser()">
        <span class="nav-icon">🚪</span>
        <span>Logout</span>
      </div>
    `;
  } else {
    // citizen / local_user
    html = `
      <div class="nav-section-title">COMMUNITY CITIZEN</div>
      <div class="nav-item ${STATE.activeTab === 'overview' ? 'active' : ''}" onclick="switchTab('overview')">
        <span class="nav-icon">📊</span>
        <span>Overview</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'submit-waste' ? 'active' : ''}" onclick="switchTab('submit-waste')">
        <span class="nav-icon">♻️</span>
        <span>Submit Waste</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'my-requests' ? 'active' : ''}" onclick="switchTab('my-requests')">
        <span class="nav-icon">📦</span>
        <span>My Requests</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'reward-points' ? 'active' : ''}" onclick="switchTab('reward-points')">
        <span class="nav-icon">💰</span>
        <span>Reward Points</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'xp' ? 'active' : ''}" onclick="switchTab('xp')">
        <span class="nav-icon">⭐</span>
        <span>Experience (XP)</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'rewards-store' ? 'active' : ''}" onclick="switchTab('rewards-store')">
        <span class="nav-icon">🎁</span>
        <span>Rewards Store</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'leaderboard' ? 'active' : ''}" onclick="switchTab('leaderboard')">
        <span class="nav-icon">🏆</span>
        <span>Leaderboard</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'impact' ? 'active' : ''}" onclick="switchTab('impact')">
        <span class="nav-icon">🌍</span>
        <span>Environmental Impact</span>
      </div>
      <div class="nav-section-title">ACCOUNT</div>
      <div class="nav-item ${STATE.activeTab === 'profile' ? 'active' : ''}" onclick="switchTab('profile')">
        <span class="nav-icon">👤</span>
        <span>My Profile</span>
      </div>
      <div class="nav-item ${STATE.activeTab === 'settings' ? 'active' : ''}" onclick="switchTab('settings')">
        <span class="nav-icon">⚙️</span>
        <span>Settings</span>
      </div>
      <div class="nav-item" onclick="logoutUser()">
        <span class="nav-icon">🚪</span>
        <span>Logout</span>
      </div>
    `;
  }

  nav.innerHTML = html;
}

// ============================================================================
// AUTHENTICATION MODAL & LOGIC
// ============================================================================

function openAuthModal(tab = 'login') {
  const modal = document.getElementById('modal-auth');
  modal.classList.add('active');
  switchAuthTab(tab);
}

function closeAuthModal() {
  document.getElementById('modal-auth').classList.remove('active');
}

function openRegisterWithRole(role) {
  openAuthModal('register');
  selectRegRole(role);
}

function switchAuthTab(tab) {
  const loginForm = document.getElementById('form-auth-login');
  const regScreen = document.getElementById('reg-role-select-screen') || document.getElementById('auth-reg-role-select');
  const regForm = document.getElementById('form-auth-register');
  const btnLogin = document.getElementById('auth-tab-btn-login');
  const btnReg = document.getElementById('auth-tab-btn-register');

  if (tab === 'login') {
    if (loginForm) loginForm.style.display = 'block';
    if (regScreen) regScreen.style.display = 'none';
    if (regForm) regForm.style.display = 'none';
    if (btnLogin) {
      btnLogin.classList.add('active');
      btnLogin.style.borderBottom = '2px solid var(--primary-500)';
    }
    if (btnReg) {
      btnReg.classList.remove('active');
      btnReg.style.borderBottom = 'none';
    }
  } else {
    if (loginForm) loginForm.style.display = 'none';
    if (regScreen) regScreen.style.display = 'block';
    if (regForm) regForm.style.display = 'none';
    if (btnReg) {
      btnReg.classList.add('active');
      btnReg.style.borderBottom = '2px solid var(--primary-500)';
    }
    if (btnLogin) {
      btnLogin.classList.remove('active');
      btnLogin.style.borderBottom = 'none';
    }
  }
}

function selectRegRole(role) {
  const roleSelectScreen = document.getElementById('reg-role-select-screen') || document.getElementById('auth-reg-role-select');
  const regForm = document.getElementById('form-auth-register');
  const roleInput = document.getElementById('reg-selected-role');
  const badge = document.getElementById('reg-form-role-badge');

  if (roleInput) roleInput.value = role;

  const labels = {
    student: '🎓 Student Cadet Registration',
    parent: '👨‍👩‍👧 Parent & Guardian Registration',
    teacher: '🏫 Teacher Coordinator Registration',
    organisation: '🏢 Corporation / Organisation Registration',
    citizen: '👤 Local User Registration'
  };
  if (badge) badge.textContent = labels[role] || 'User Registration';

  // Toggle role-specific field containers
  const subfieldIds = {
    student: 'fields-role-student',
    parent: 'fields-role-parent',
    teacher: 'fields-role-teacher',
    organisation: 'fields-role-org',
    citizen: 'fields-role-citizen'
  };

  Object.entries(subfieldIds).forEach(([r, id]) => {
    const el = document.getElementById(id);
    if (el) el.style.display = (r === role) ? 'block' : 'none';
  });

  if (roleSelectScreen) roleSelectScreen.style.display = 'none';
  if (regForm) regForm.style.display = 'block';
}

function backToRoleSelect() {
  const roleSelectScreen = document.getElementById('reg-role-select-screen') || document.getElementById('auth-reg-role-select');
  const regForm = document.getElementById('form-auth-register');
  if (regForm) regForm.style.display = 'none';
  if (roleSelectScreen) roleSelectScreen.style.display = 'block';
}

function togglePasswordVisibility(inputId) {
  const input = document.getElementById(inputId);
  if (input) {
    input.type = input.type === 'password' ? 'text' : 'password';
  }
}

async function handleLoginSubmit(e) {
  e.preventDefault();
  const identifier = document.getElementById('login-identifier').value.trim();
  const password = document.getElementById('login-password').value;
  const remember = document.getElementById('login-remember').checked;

  try {
    const res = await api('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, remember_me: remember })
    });

    STATE.token = res.token;
    STATE.user = res.user;
    localStorage.setItem('prithvi_token', res.token);

    closeAuthModal();
    showAppShell();
    updateUserUI();
    showToast(`Welcome back, ${res.user.full_name}!`, 'success');

    // Switch to role-appropriate home tab
    switchTab(getRoleHomeTab(res.user.role));
    loadNotifications();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function handleRegisterSubmit(e) {
  if (e) e.preventDefault();
  const role = (document.getElementById('reg-selected-role')?.value || 'citizen').toLowerCase();
  const full_name = (document.getElementById('reg-name')?.value || '').trim();
  const email = (document.getElementById('reg-email')?.value || '').trim();
  const mobile = (document.getElementById('reg-mobile')?.value || '').trim();
  const password = document.getElementById('reg-password')?.value || '';
  const confirm_password = document.getElementById('reg-confirm-password')?.value || '';

  if (!full_name) {
    showToast('Please enter your full name', 'error');
    return;
  }
  if (!email || !email.includes('@')) {
    showToast('Please enter a valid email address', 'error');
    return;
  }
  const cleanMobile = mobile.replace(/\D/g, '');
  if (cleanMobile.length < 10) {
    showToast('Please enter a valid 10-digit mobile number', 'error');
    return;
  }
  if (!password || password.length < 6) {
    showToast('Password must be at least 6 characters long', 'error');
    return;
  }
  if (password !== confirm_password) {
    showToast('Passwords do not match!', 'error');
    return;
  }

  const payload = {
    role,
    full_name,
    email,
    mobile: cleanMobile,
    password,
    confirm_password
  };

  if (role === 'student') {
    payload.school_name = (document.getElementById('reg-stu-school')?.value || 'Kendriya Vidyalaya No. 1, Simrol').trim();
    payload.class_name = (document.getElementById('reg-stu-class')?.value || 'Class 10A').trim();
    payload.roll_number = (document.getElementById('reg-stu-roll')?.value || '101').trim();
    payload.student_id = (document.getElementById('reg-stu-id')?.value || '').trim();
    payload.parent_contact = (document.getElementById('reg-stu-parent-contact')?.value || cleanMobile).trim();
  } else if (role === 'parent') {
    payload.address = (document.getElementById('reg-par-address')?.value || 'Indore').trim();
    payload.child_school = (document.getElementById('reg-par-school')?.value || 'Kendriya Vidyalaya No. 1, Simrol').trim();
    payload.child_name = (document.getElementById('reg-par-child-name')?.value || 'Student Cadet').trim();
    payload.relationship = document.getElementById('reg-par-relationship')?.value || 'Parent';
  } else if (role === 'teacher') {
    payload.school_name = (document.getElementById('reg-teach-school')?.value || 'Kendriya Vidyalaya No. 1, Simrol').trim();
    payload.designation = (document.getElementById('reg-teach-designation')?.value || 'Environmental Science Teacher').trim();
    payload.teacher_id = (document.getElementById('reg-teach-id')?.value || '').trim();
  } else if (role === 'organisation') {
    payload.org_type = document.getElementById('reg-org-type')?.value || 'Municipal Corporation';
    payload.org_name = (document.getElementById('reg-org-name')?.value || full_name).trim();
    payload.org_reg_no = (document.getElementById('reg-org-regno')?.value || '').trim();
    payload.representative_name = (document.getElementById('reg-org-rep')?.value || full_name).trim();
    payload.address = (document.getElementById('reg-org-address')?.value || 'Operating Depot').trim();
    payload.city = (document.getElementById('reg-org-city')?.value || 'Indore').trim();
    payload.pincode = (document.getElementById('reg-org-pincode')?.value || '452020').trim();
  } else {
    payload.address = (document.getElementById('reg-cit-address')?.value || 'Indore Residential').trim();
    payload.city = (document.getElementById('reg-cit-city')?.value || 'Indore').trim();
    payload.pincode = (document.getElementById('reg-cit-pincode')?.value || '452010').trim();
  }

  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload)
    });

    STATE.token = res.token;
    STATE.user = res.user;
    localStorage.setItem('prithvi_token', res.token);

    closeAuthModal();
    showAppShell();
    updateUserUI();

    if (res.user.approval_status === 'pending_approval') {
      showToast('Registration submitted! Account is pending administrator verification.', 'info');
    } else {
      showToast('Account registered successfully! +20 XP awarded.', 'success');
    }

    switchTab(getRoleHomeTab(res.user.role));
    loadNotifications();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function demoLogin(email) {
  try {
    let res;
    try {
      res = await api('/api/auth/demo-switch', {
        method: 'POST',
        body: JSON.stringify({ identifier: email })
      });
    } catch (e) {
      res = await api('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ identifier: email, password: 'Prithvi@2026' })
      });
    }

    STATE.token = res.token;
    STATE.user = res.user;
    localStorage.setItem('prithvi_token', res.token);

    showAppShell();
    updateUserUI();
    showToast(`Logged in as ${res.user.full_name} (${res.user.role.toUpperCase()})`, 'success');

    switchTab(getRoleHomeTab(res.user.role));
    loadNotifications();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function logoutUser() {
  localStorage.removeItem('prithvi_token');
  STATE.token = null;
  STATE.user = null;
  showToast('Logged out successfully.', 'info');
  showLandingPage();
}

// Forgot Password Flow
function openForgotPasswordModal() {
  closeAuthModal();
  document.getElementById('modal-forgot-password').classList.add('active');
  document.getElementById('forgot-step-1').style.display = 'block';
  document.getElementById('forgot-step-2').style.display = 'none';
}

function closeForgotPasswordModal() {
  document.getElementById('modal-forgot-password').classList.remove('active');
}

async function requestResetCode() {
  const identifier = document.getElementById('forgot-identifier').value.trim();
  if (!identifier) {
    showToast('Please enter your email or mobile', 'error');
    return;
  }
  try {
    const res = await api('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier })
    });
    showToast(res.hint || res.message, 'success');
    document.getElementById('forgot-step-1').style.display = 'none';
    document.getElementById('forgot-step-2').style.display = 'block';
    if (res.demo_otp) {
      document.getElementById('reset-code').value = res.demo_otp;
    }
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function submitPasswordReset() {
  const identifier = document.getElementById('forgot-identifier').value.trim();
  const reset_code = document.getElementById('reset-code').value.trim();
  const new_password = document.getElementById('reset-new-password').value;
  const confirm_password = document.getElementById('reset-confirm-password').value;

  try {
    const res = await api('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify({ identifier, reset_code, new_password, confirm_password })
    });
    showToast(res.message, 'success');
    closeForgotPasswordModal();
    openAuthModal('login');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// TAB NAVIGATION SYSTEM
// ============================================================================

function switchTab(tabId) {
  STATE.activeTab = tabId;

  // Hide all panels
  document.querySelectorAll('.view-panel').forEach(p => (p.style.display = 'none'));

  // Show active panel
  const target = document.getElementById(`panel-${tabId}`);
  if (target) target.style.display = 'block';

  // Update sidebar active highlights
  document.querySelectorAll('.sidebar-menu .nav-item').forEach(item => {
    item.classList.remove('active');
    if (item.getAttribute('onclick') && item.getAttribute('onclick').includes(tabId)) {
      item.classList.add('active');
    }
  });

  // Update Topbar Titles
  const titles = {
    'student-dash': { title: 'Student Cadet Dashboard', sub: 'School pollution control missions and team standing' },
    'parent-dash': { title: 'Parent & Guardian Portal', sub: 'Track and support your child’s environmental leadership' },
    'overview': { title: 'Dashboard Overview', sub: 'Real-time status of your waste contributions and rewards' },
    'submit-waste': { title: 'Submit Waste Collection', sub: 'Categorize waste and trigger automatic authority routing' },
    'my-requests': { title: 'My Waste Requests', sub: 'Live tracking of pickup, weigh-ins, and verification' },
    'reward-points': { title: 'Reward Points Balance', sub: 'Verified point ledger and active conversion rates' },
    'xp': { title: 'Experience Points (XP)', sub: 'Credibility milestone tracking and participation tier' },
    'rewards-store': { title: 'Eco-Essentials Rewards Store', sub: 'Redeem your verified points for daily essentials' },
    'leaderboard': { title: 'Community Leaderboard', sub: 'Top environmental contributors across Indore' },
    'impact': { title: 'Environmental Analytics', sub: '100% verified metrics from municipal weigh-ins and schools' },
    'profile': { title: 'My Profile', sub: 'Manage personal and pickup contact details' },
    'settings': { title: 'Settings', sub: 'Platform preferences and environmental theme modes' },
    'authority-dash': { title: 'Collection Authority Workspace', sub: 'Weigh-in verification, pickup dispatch, and routing' },
    'school-dash': { title: 'School Pollution Challenge', sub: 'Vidyalaya 4-team monthly rotation and teacher scoring' },
    'admin-panel': { title: 'Admin Master Panel', sub: 'Platform settings, authority approvals, and system audit logs' }
  };

  const info = titles[tabId] || { title: 'Dashboard', sub: '' };
  document.getElementById('topbar-title').textContent = info.title;
  document.getElementById('topbar-subtitle').textContent = info.sub;

  // Trigger data loaders
  if (tabId === 'overview') loadOverviewData();
  else if (tabId === 'student-dash') loadStudentDashboard();
  else if (tabId === 'parent-dash') loadParentDashboard();
  else if (tabId === 'my-requests') loadMyRequests();
  else if (tabId === 'reward-points') loadPointsHistory();
  else if (tabId === 'xp') loadXpData();
  else if (tabId === 'rewards-store') loadStoreData();
  else if (tabId === 'leaderboard') loadLeaderboard('all_time');
  else if (tabId === 'impact') loadImpactAnalytics();
  else if (tabId === 'authority-dash') loadAuthorityRequests();
  else if (tabId === 'school-dash') loadSchoolData();
  else if (tabId === 'admin-panel') loadAdminData();

  // Close mobile sidebar if open
  const sb = document.getElementById('app-sidebar');
  if (sb && sb.classList.contains('open')) sb.classList.remove('open');

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function scrollToSection(id) {
  const el = document.getElementById(id);
  if (el) el.scrollIntoView({ behavior: 'smooth' });
}

// ============================================================================
// CITIZEN: WASTE SUBMISSION WORKFLOW
// ============================================================================

function selectWasteCategory(catId) {
  STATE.selectedCategory = catId;
  document.getElementById('input-waste-category').value = catId;

  document.querySelectorAll('.category-select-card').forEach(c => c.classList.remove('selected'));
  if (catId === 'cat-non-agri') document.getElementById('cat-card-non-agri').classList.add('selected');
  else if (catId === 'cat-agri') document.getElementById('cat-card-agri').classList.add('selected');
  else if (catId === 'cat-ewaste') document.getElementById('cat-card-ewaste').classList.add('selected');
}

async function handleWasteSubmit(e) {
  e.preventDefault();
  const category_id = document.getElementById('input-waste-category').value;
  const waste_type = document.getElementById('input-waste-type').value.trim();
  const estimated_qty = document.getElementById('input-waste-qty').value;
  const unit = document.getElementById('input-waste-unit').value;
  const address = document.getElementById('input-waste-address').value.trim();
  const city = document.getElementById('input-waste-city').value.trim();
  const pincode = document.getElementById('input-waste-pincode').value.trim();
  const preferred_date = document.getElementById('input-waste-date').value;
  const description = document.getElementById('input-waste-desc').value.trim();
  const photoInput = document.getElementById('input-waste-photo');

  const formData = new FormData();
  formData.append('category_id', category_id);
  formData.append('waste_type', waste_type);
  formData.append('estimated_qty', estimated_qty);
  formData.append('unit', unit);
  formData.append('address', address);
  formData.append('city', city);
  formData.append('pincode', pincode);
  formData.append('preferred_date', preferred_date);
  formData.append('description', description);

  if (photoInput && photoInput.files && photoInput.files[0]) {
    formData.append('waste_photo', photoInput.files[0]);
  } else {
    // Provide appropriate category fallback image
    const fallbacks = {
      'cat-non-agri': '/assets/sample-plastic.jpg',
      'cat-agri': '/assets/sample-agri.jpg',
      'cat-ewaste': '/assets/sample-ewaste.jpg'
    };
    formData.append('photo_fallback', fallbacks[category_id] || '/assets/sample-generic.jpg');
  }

  try {
    const res = await api('/api/waste/submit', {
      method: 'POST',
      body: formData
    });

    showToast(`Request ${res.request.id} submitted! Routed to ${res.request.authority_name}`, 'success');
    document.getElementById('form-submit-waste').reset();
    initDefaultDate();
    switchTab('my-requests');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// CITIZEN: MY REQUESTS & OVERVIEW DATA
// ============================================================================

function statusBadgeHtml(status) {
  const s = (status || '').toLowerCase();
  let cls = 'submitted';
  if (s === 'accepted') cls = 'accepted';
  else if (s.includes('scheduled')) cls = 'scheduled';
  else if (s === 'collected') cls = 'collected';
  else if (s === 'verified') cls = 'verified';
  else if (s === 'rejected') cls = 'rejected';

  return `<span class="status-pill ${cls}">${status}</span>`;
}

async function loadOverviewData() {
  try {
    const reqRes = await api('/api/waste/my-requests');
    const requests = reqRes.requests || [];

    const verifiedReqs = requests.filter(r => r.status === 'Verified');
    const totalKg = verifiedReqs.reduce((sum, r) => sum + (r.verified_qty || 0), 0);

    const kgEl = document.getElementById('card-stat-kg');
    if (kgEl) kgEl.textContent = Math.round(totalKg * 10) / 10;

    const countEl = document.getElementById('card-stat-verified-count');
    if (countEl) countEl.textContent = verifiedReqs.length;

    const badgeReqCount = document.getElementById('badge-my-requests');
    if (badgeReqCount) badgeReqCount.textContent = requests.length;

    // Populate Overview Table (top 4 recent)
    const tbody = document.getElementById('overview-requests-tbody');
    if (tbody) {
      if (requests.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:20px;">No collection requests yet. Submit your first request above!</td></tr>`;
      } else {
        tbody.innerHTML = requests.slice(0, 4).map(r => `
          <tr>
            <td><strong>${r.id}</strong></td>
            <td>${r.waste_type}</td>
            <td>${r.verified_qty ? `${r.verified_qty} kg (verified)` : `${r.estimated_qty} ${r.unit}`}</td>
            <td><small>${r.authority_name || 'Municipal Wing'}</small></td>
            <td>${statusBadgeHtml(r.status)}</td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    console.error('Failed to load overview data', err);
  }
}

async function loadMyRequests() {
  try {
    const res = await api('/api/waste/my-requests');
    const requests = res.requests || [];
    const tbody = document.getElementById('my-requests-tbody');

    const badge = document.getElementById('badge-my-requests');
    if (badge) badge.textContent = requests.length;

    if (!tbody) return;
    if (requests.length === 0) {
      tbody.innerHTML = `<tr><td colspan="9" style="text-align:center; color:var(--text-muted); padding:30px;">No requests found. Click "+ New Request" to schedule a pickup!</td></tr>`;
      return;
    }

    tbody.innerHTML = requests.map(r => `
      <tr>
        <td><strong>${r.id}</strong></td>
        <td><small>${new Date(r.created_at).toLocaleDateString()}</small></td>
        <td><span style="font-size:0.8rem; color:var(--primary-500);">${r.category_name}</span></td>
        <td>${r.waste_type}</td>
        <td>${r.estimated_qty} ${r.unit}</td>
        <td><strong>${r.verified_qty ? `${r.verified_qty} kg` : '—'}</strong></td>
        <td><small>${r.authority_name}</small></td>
        <td>${statusBadgeHtml(r.status)}</td>
        <td>${r.verified_points > 0 ? `<span style="color:var(--accent-amber); font-weight:700;">+${r.verified_points}</span>` : '—'}</td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load requests: ' + err.message, 'error');
  }
}

// ============================================================================
// CITIZEN: REWARD POINTS & STORE
// ============================================================================

async function loadPointsHistory() {
  try {
    const res = await api('/api/rewards/balance');
    const balanceEl = document.getElementById('points-page-balance');
    if (balanceEl) balanceEl.textContent = res.reward_points || 0;

    const tbody = document.getElementById('points-history-tbody');
    if (!tbody) return;

    const history = res.history || [];
    if (history.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:20px;">No transactions yet. Complete verified waste pickups to earn points!</td></tr>`;
      return;
    }

    tbody.innerHTML = history.map(t => `
      <tr>
        <td><small>${new Date(t.created_at).toLocaleString()}</small></td>
        <td><span class="status-pill ${t.type === 'credit' ? 'verified' : 'rejected'}">${t.type.toUpperCase()}</span></td>
        <td><strong style="color:${t.points > 0 ? 'var(--primary-500)' : 'var(--accent-red)'}">${t.points > 0 ? '+' + t.points : t.points}</strong></td>
        <td>${t.description}</td>
        <td><small>${t.request_id || 'Store Order'}</small></td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('Failed to load points history', err);
  }
}

async function loadStoreData() {
  try {
    const userRes = await api('/api/auth/me');
    const userPts = userRes.user.reward_points || 0;
    const ptsEl = document.getElementById('store-user-points');
    if (ptsEl) ptsEl.textContent = userPts;

    const prodRes = await api('/api/rewards/store');
    const products = prodRes.products || [];
    const grid = document.getElementById('store-products-grid');

    const icons = {
      'notebook': '📓',
      'pencil': '✏️',
      'bottle': '🍶',
      'bag': '🛍️',
      'bamboo': '🎋',
      'compost': '🪴',
      'plant': '🌱',
      'box': '📦'
    };

    if (grid) {
      grid.innerHTML = products.map(p => {
        const canAfford = userPts >= p.points && p.stock > 0;
        return `
          <div class="product-card">
            <div class="product-image-wrap">
              <span class="product-badge-cat">${p.category}</span>
              <span class="product-badge-stock ${p.stock > 0 ? 'stock-in' : 'stock-out'}">${p.stock > 0 ? `${p.stock} in stock` : 'Out of Stock'}</span>
              <span>${icons[p.image_icon] || '🎁'}</span>
            </div>
            <div class="product-body">
              <div class="product-name">${p.name}</div>
              <div class="product-desc">${p.description}</div>
              <div class="product-footer">
                <div class="product-points">💰 ${p.points} <span style="font-size:0.75rem; color:var(--text-muted); font-weight:normal;">pts</span></div>
                <button class="${canAfford ? 'btn-primary' : 'btn-secondary'}" 
                        ${!canAfford ? 'disabled style="opacity:0.5; cursor:not-allowed;"' : ''}
                        onclick='openRedeemModal(${JSON.stringify(p).replace(/'/g, "&#39;")})'>
                  ${p.stock <= 0 ? 'Sold Out' : canAfford ? 'Redeem' : 'Need More Pts'}
                </button>
              </div>
            </div>
          </div>
        `;
      }).join('');
    }

    // Load user's redemptions
    const redRes = await api('/api/rewards/my-redemptions');
    const rBody = document.getElementById('my-redemptions-tbody');
    if (rBody) {
      const redemptions = redRes.redemptions || [];
      if (redemptions.length === 0) {
        rBody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:20px;">No redemption orders yet. Redeem your points for items above!</td></tr>`;
      } else {
        rBody.innerHTML = redemptions.map(r => `
          <tr>
            <td><strong>${r.id}</strong></td>
            <td><small>${new Date(r.created_at).toLocaleDateString()}</small></td>
            <td>${r.product_name}</td>
            <td><strong style="color:var(--accent-amber);">${r.points_spent} pts</strong></td>
            <td><small>${r.delivery_address}</small></td>
            <td>${statusBadgeHtml(r.status)}</td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    showToast('Failed to load store: ' + err.message, 'error');
  }
}

function openRedeemModal(product) {
  STATE.selectedRedeemProduct = product;
  document.getElementById('modal-redeem-prod-name').textContent = product.name;
  document.getElementById('modal-redeem-prod-points').textContent = product.points;

  const addrInput = document.getElementById('modal-redeem-address');
  if (STATE.user && STATE.user.address) {
    addrInput.value = `${STATE.user.address}, ${STATE.user.city} - ${STATE.user.pincode}`;
  }

  document.getElementById('modal-redeem-confirm').classList.add('active');
}

function closeRedeemModal() {
  document.getElementById('modal-redeem-confirm').classList.remove('active');
  STATE.selectedRedeemProduct = null;
}

async function confirmRedemptionAction() {
  if (!STATE.selectedRedeemProduct) return;
  const shipping_address = document.getElementById('modal-redeem-address').value.trim();

  try {
    const res = await api('/api/rewards/redeem', {
      method: 'POST',
      body: JSON.stringify({
        product_id: STATE.selectedRedeemProduct.id,
        shipping_address
      })
    });

    closeRedeemModal();
    showToast(res.message, 'success');
    STATE.user.reward_points = res.remaining_points;
    updateUserUI();
    loadStoreData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// CITIZEN: EXPERIENCE POINTS & LEADERBOARD
// ============================================================================

async function loadXpData() {
  try {
    const res = await api('/api/xp/history');
    const totalXp = res.total_xp || 0;
    const lvl = res.level_info || {};

    const badgeEl = document.getElementById('xp-page-badge');
    if (badgeEl) {
      badgeEl.textContent = lvl.level;
      badgeEl.style.color = lvl.color;
    }

    const totalEl = document.getElementById('xp-page-total');
    if (totalEl) totalEl.textContent = `${totalXp} XP`;

    const fillEl = document.getElementById('xp-page-fill');
    if (fillEl) fillEl.style.width = `${lvl.progress}%`;

    const tbody = document.getElementById('xp-history-tbody');
    if (tbody) {
      const txs = res.transactions || [];
      if (txs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted); padding:20px;">No XP activities recorded yet.</td></tr>`;
      } else {
        tbody.innerHTML = txs.map(t => `
          <tr>
            <td><small>${new Date(t.created_at).toLocaleString()}</small></td>
            <td><strong style="color:var(--primary-500);">+${t.xp} XP</strong></td>
            <td>${t.reason}</td>
            <td><small>${t.request_id || 'System Credibility'}</small></td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    console.error('Failed to load XP history', err);
  }
}

async function loadLeaderboard(filter = 'all_time') {
  // Update button active state
  ['all', 'month', 'week'].forEach(k => {
    const btn = document.getElementById(`btn-lb-${k}`);
    if (btn) btn.classList.remove('active');
  });
  const activeBtn = filter === 'weekly' ? document.getElementById('btn-lb-week') :
                    filter === 'monthly' ? document.getElementById('btn-lb-month') :
                    document.getElementById('btn-lb-all');
  if (activeBtn) activeBtn.classList.add('active');

  try {
    const res = await api(`/api/xp/leaderboard?filter=${filter}`);
    const list = res.leaderboard || [];
    const tbody = document.getElementById('leaderboard-tbody');

    if (!tbody) return;
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:20px;">No ranked contributors for this timeframe.</td></tr>`;
      return;
    }

    const rankMedals = { 1: '🥇 1', 2: '🥈 2', 3: '🥉 3' };

    tbody.innerHTML = list.map(item => `
      <tr style="${item.rank <= 3 ? 'background:rgba(16,185,129,0.04); font-weight:600;' : ''}">
        <td><strong>${rankMedals[item.rank] || item.rank}</strong></td>
        <td>${item.public_name}</td>
        <td><small>${item.city}</small></td>
        <td><span class="status-pill verified">${item.level_name}</span></td>
        <td><strong style="color:var(--primary-500);">${item.xp} XP</strong></td>
        <td>${item.verified_collections}</td>
        <td><strong>${item.total_waste_kg} kg</strong></td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load leaderboard: ' + err.message, 'error');
  }
}

// ============================================================================
// ENVIRONMENTAL IMPACT ANALYTICS
// ============================================================================

async function loadImpactAnalytics() {
  try {
    const res = await api('/api/analytics/overview');
    const d = res.data;

    document.getElementById('impact-total-waste').textContent = d.total_waste_collected_kg;
    document.getElementById('impact-agri-waste').textContent = d.agri_waste_kg;
    document.getElementById('impact-ewaste').textContent = d.ewaste_kg;
    document.getElementById('impact-plants').textContent = d.school_metrics.total_plants_maintained;

    if (window.PrithviCharts) {
      window.PrithviCharts.renderDonutChart('chart-category-dist', d.category_distribution);
      window.PrithviCharts.renderBarChart('chart-monthly-trend', d.monthly_trend);
    }
  } catch (err) {
    console.error('Failed to load impact analytics', err);
  }
}

// ============================================================================
// COLLECTION AUTHORITY WORKFLOW
// ============================================================================

async function loadAuthorityRequests() {
  const catFilter = document.getElementById('auth-filter-category')?.value || '';
  const statusFilter = document.getElementById('auth-filter-status')?.value || '';

  const pendingBanner = document.getElementById('org-pending-banner');
  const isPending = STATE.user && STATE.user.approval_status === 'pending_approval';
  if (pendingBanner) {
    pendingBanner.style.display = isPending ? 'flex' : 'none';
  }

  const nameEl = document.getElementById('org-display-name');
  if (nameEl && STATE.user) {
    nameEl.textContent = STATE.user.org_name || STATE.user.full_name;
  }
  const typeEl = document.getElementById('org-type-badge');
  if (typeEl && STATE.user) {
    typeEl.textContent = STATE.user.org_type || 'Waste Collection Authority';
  }

  const url = `/api/waste/authority/requests?category=${catFilter}&status=${statusFilter}`;
  try {
    const res = await api(url);
    const requests = res.requests || [];
    const tbody = document.getElementById('authority-requests-tbody');

    const pendingCount = requests.filter(r => ['Submitted', 'Awaiting Authority Response', 'Accepted'].includes(r.status)).length;
    const badge = document.getElementById('badge-auth-pending');
    if (badge) badge.textContent = pendingCount;

    if (!tbody) return;
    if (requests.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:30px;">No requests matching current filter.</td></tr>`;
      return;
    }

    tbody.innerHTML = requests.map(r => `
      <tr>
        <td><strong>${r.id}</strong><br><small>${new Date(r.created_at).toLocaleDateString()}</small></td>
        <td><strong>${r.user_name}</strong><br><small>📱 ${r.user_mobile}</small></td>
        <td><span style="color:var(--primary-500); font-size:0.8rem;">${r.category_name}</span><br>${r.waste_type}</td>
        <td><strong>${r.estimated_qty} ${r.unit}</strong></td>
        <td><small>${r.address}, ${r.city} (${r.pincode})</small></td>
        <td>${statusBadgeHtml(r.status)}</td>
        <td>
          ${isPending ? '<span class="status-pill scheduled" style="font-size:0.75rem;">Account Pending Admin Approval</span>' : `
          <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${r.status === 'Submitted' ? `
              <button class="btn-primary" style="padding:4px 8px; font-size:0.75rem;" onclick="authorityAction('${r.id}', 'accept')">Accept</button>
              <button class="btn-danger" style="padding:4px 8px; font-size:0.75rem;" onclick="authorityAction('${r.id}', 'reject')">Reject</button>
            ` : ''}

            ${r.status === 'Accepted' ? `
              <button class="btn-secondary" style="padding:4px 8px; font-size:0.75rem;" onclick="authorityPromptSchedule('${r.id}')">📅 Schedule</button>
            ` : ''}

            ${r.status === 'Collection Scheduled' ? `
              <button class="btn-secondary" style="padding:4px 8px; font-size:0.75rem;" onclick="authorityAction('${r.id}', 'collected')">🚛 Mark Collected</button>
            ` : ''}

            ${(r.status === 'Collected' || r.status === 'Collection Scheduled' || r.status === 'Accepted') ? `
              <button class="btn-primary" style="padding:4px 8px; font-size:0.75rem; background:linear-gradient(135deg, #2563eb, #3b82f6);" onclick="openVerifyModal('${r.id}', '${r.user_name}', ${r.estimated_qty})">⚖️ Verify Weigh-in</button>
            ` : ''}

            ${r.status === 'Verified' ? `
              <span style="color:var(--primary-500); font-weight:700; font-size:0.8rem;">Verified: ${r.verified_qty}kg (+${r.verified_points}pts)</span>
            ` : ''}
          </div>
          `}
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Authority load failed: ' + err.message, 'error');
  }
}

async function authorityAction(reqId, action) {
  try {
    const res = await api(`/api/waste/requests/${reqId}/${action}`, { method: 'POST', body: JSON.stringify({}) });
    showToast(res.message, 'success');
    loadAuthorityRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function authorityPromptSchedule(reqId) {
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const defDate = tomorrow.toISOString().split('T')[0];
  const date = prompt('Enter scheduled collection date (YYYY-MM-DD):', defDate);
  if (!date) return;

  try {
    const res = await api(`/api/waste/requests/${reqId}/schedule`, {
      method: 'POST',
      body: JSON.stringify({ scheduled_date: date })
    });
    showToast(res.message, 'success');
    loadAuthorityRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Authority Certified Verification Modal
function openVerifyModal(reqId, userName, estQty) {
  document.getElementById('verify-hidden-req-id').value = reqId;
  document.getElementById('verify-req-id').textContent = reqId;
  document.getElementById('verify-user-name').textContent = userName;
  document.getElementById('verify-qty').value = estQty || 10;
  document.getElementById('modal-authority-verify').classList.add('active');
}

function closeVerifyModal() {
  document.getElementById('modal-authority-verify').classList.remove('active');
}

async function handleVerificationSubmit(e) {
  e.preventDefault();
  const reqId = document.getElementById('verify-hidden-req-id').value;
  const verified_qty = document.getElementById('verify-qty').value;
  const quality_rating = document.getElementById('verify-quality').value;
  const notes = document.getElementById('verify-notes').value.trim();
  const fileInput = document.getElementById('verify-receipt-photo');

  const formData = new FormData();
  formData.append('verified_qty', verified_qty);
  formData.append('quality_rating', quality_rating);
  formData.append('notes', notes);

  if (fileInput && fileInput.files && fileInput.files[0]) {
    formData.append('verification_photo', fileInput.files[0]);
  } else {
    formData.append('receipt_fallback', '/assets/sample-receipt1.jpg');
  }

  try {
    const res = await api(`/api/waste/requests/${reqId}/verify`, {
      method: 'POST',
      body: formData
    });

    closeVerifyModal();
    showToast(res.message, 'success');
    loadAuthorityRequests();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// SCHOOL POLLUTION CONTROL CHALLENGE
// ============================================================================

async function loadSchoolData() {
  try {
    // 1. Load Monthly Standings
    const standRes = await api('/api/school/monthly-standings');
    const standings = standRes.standings || [];
    const sBody = document.getElementById('school-standings-tbody');

    if (sBody) {
      sBody.innerHTML = standings.map(team => `
        <tr style="${team.rank === 1 ? 'background:rgba(16,185,129,0.06); font-weight:700;' : ''}">
          <td><strong>${team.rank === 1 ? '🥇' : team.rank === 2 ? '🥈' : team.rank === 3 ? '🥉' : ''} ${team.rank}</strong></td>
          <td>
            <div style="display:flex; align-items:center; gap:8px;">
              <span style="width:10px; height:10px; border-radius:50%; background:${team.theme_color};"></span>
              <strong>${team.team_name}</strong>
            </div>
          </td>
          <td><small>${team.leader_name}</small></td>
          <td>${team.week_scores[1] || '—'}</td>
          <td>${team.week_scores[2] || '—'}</td>
          <td>${team.week_scores[3] || '—'}</td>
          <td>${team.week_scores[4] || '—'}</td>
          <td><strong style="color:var(--primary-500); font-size:1.1rem;">${team.cumulative_score} / 400</strong></td>
          <td><small>${team.total_impact_score} pts</small></td>
          <td>${team.rank === 1 ? '<span class="status-pill verified">Current Champion</span>' : '<span class="status-pill submitted">Contender</span>'}</td>
        </tr>
      `).join('');
    }

    // 2. Load 4-Week Automatic Task Rotation Schedule
    const rotRes = await api('/api/school/rotation');
    const rBody = document.getElementById('school-rotation-tbody');
    if (rBody && rotRes.matrix) {
      rBody.innerHTML = rotRes.matrix.map(row => {
        const getTask = key => {
          const m = row.assignments.find(a => a.team_key === key);
          return m ? m.assigned_task : '—';
        };
        return `
          <tr>
            <td><strong>Week ${row.week}</strong></td>
            <td><span style="color:#10b981; font-weight:600;">${getTask('A')}</span></td>
            <td><span style="color:#f59e0b; font-weight:600;">${getTask('B')}</span></td>
            <td><span style="color:#3b82f6; font-weight:600;">${getTask('C')}</span></td>
            <td><span style="color:#ef4444; font-weight:600;">${getTask('D')}</span></td>
          </tr>
        `;
      }).join('');
    }
  } catch (err) {
    showToast('Failed to load school challenge: ' + err.message, 'error');
  }
}

function openEvaluateModal() {
  document.getElementById('modal-school-evaluate').classList.add('active');
  updateAssignedTaskPreview();
}

function closeEvaluateModal() {
  document.getElementById('modal-school-evaluate').classList.remove('active');
}

function updateAssignedTaskPreview() {
  const teamVal = document.getElementById('eval-team-select').value;
  const weekVal = parseInt(document.getElementById('eval-week-select').value, 10);
  const teamKey = teamVal.split('-')[1].toUpperCase();

  const tasks = [
    'Task 1: Plantation and Watering',
    'Task 2: Dust Control',
    'Task 3: Proper Garbage Disposal',
    'Task 4: Smoke and Burning Prevention'
  ];
  const offsets = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
  const taskIdx = (offsets[teamKey] + (weekVal - 1)) % 4;

  document.getElementById('eval-assigned-task-label').textContent = tasks[taskIdx];
}

async function handleSchoolEvaluateSubmit(e) {
  e.preventDefault();
  const team_id = document.getElementById('eval-team-select').value;
  const week_number = document.getElementById('eval-week-select').value;
  const score_completion = document.getElementById('eval-score-comp').value;
  const score_impact = document.getElementById('eval-score-imp').value;
  const score_regularity = document.getElementById('eval-score-reg').value;
  const score_participation = document.getElementById('eval-score-part').value;
  const score_documentation = document.getElementById('eval-score-doc').value;
  const remarks = document.getElementById('eval-remarks').value.trim();
  const fileInput = document.getElementById('eval-evidence-photo');

  const formData = new FormData();
  formData.append('team_id', team_id);
  formData.append('week_number', week_number);
  formData.append('score_completion', score_completion);
  formData.append('score_impact', score_impact);
  formData.append('score_regularity', score_regularity);
  formData.append('score_participation', score_participation);
  formData.append('score_documentation', score_documentation);
  formData.append('remarks', remarks);

  if (fileInput && fileInput.files && fileInput.files[0]) {
    formData.append('evidence_photo', fileInput.files[0]);
  } else {
    formData.append('photo_fallback', '/assets/sample-school-plant.jpg');
  }

  try {
    const res = await api('/api/school/evaluate', {
      method: 'POST',
      body: formData
    });
    closeEvaluateModal();
    showToast(res.message, 'success');
    loadSchoolData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function viewChampionCertificate() {
  try {
    const standRes = await api('/api/school/monthly-standings');
    const winner = standRes.current_champion;
    if (!winner) {
      showToast('No champion evaluated yet.', 'info');
      return;
    }
    document.getElementById('cert-team-name').textContent = winner.team_name;
    document.getElementById('cert-total-score').textContent = `${winner.cumulative_score} / 400 points`;
    document.getElementById('modal-champion-certificate').classList.add('active');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function closeCertificateModal() {
  document.getElementById('modal-champion-certificate').classList.remove('active');
}

// ============================================================================
// ADMIN MASTER CONTROL PANEL
// ============================================================================

function switchAdminSubtab(subtab) {
  const tabs = ['approvals', 'users', 'links', 'authorities', 'settings', 'audit'];
  tabs.forEach(k => {
    const tabEl = document.getElementById(`admin-subtab-${k}`);
    const btnEl = document.getElementById(`btn-admin-tab-${k}`);
    if (tabEl) tabEl.style.display = (k === subtab) ? 'block' : 'none';
    if (btnEl) {
      if (k === subtab) btnEl.classList.add('active');
      else btnEl.classList.remove('active');
    }
  });

  if (subtab === 'approvals') loadAdminApprovals();
  else if (subtab === 'users') loadAdminUsers();
  else if (subtab === 'links') loadAdminLinks();
  else if (subtab === 'authorities') loadAdminAuthorities();
  else if (subtab === 'settings') loadAdminSettings();
  else if (subtab === 'audit') loadAdminAudit();
}

async function loadAdminData() {
  switchAdminSubtab('approvals');
}

async function loadAdminApprovals() {
  try {
    const res = await api('/api/admin/pending-approvals');
    const list = res.pending_accounts || [];
    const tbody = document.getElementById('admin-approvals-tbody');
    if (!tbody) return;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">No pending organisations or teacher accounts awaiting approval. All clear!</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(item => `
      <tr>
        <td>
          <strong>${item.org_name || item.full_name}</strong>
          <div style="font-size:0.75rem; color:var(--text-muted);">Rep: ${item.representative_name || item.full_name}</div>
        </td>
        <td>
          <span class="status-pill scheduled">${(item.org_type || item.role).toUpperCase()}</span>
        </td>
        <td>
          <div>${item.email}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${item.mobile}</div>
        </td>
        <td>${item.city || 'Indore'} (${item.pincode || '452020'})</td>
        <td>
          <div style="font-family:monospace; font-size:0.8rem;">${item.org_reg_no || item.teacher_id || 'REG-PENDING'}</div>
        </td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn-primary" style="padding:4px 10px; font-size:0.78rem;" onclick="adminApproveAccount('${item.id}')">✅ Approve</button>
            <button class="btn-danger" style="padding:4px 10px; font-size:0.78rem;" onclick="adminRejectAccount('${item.id}')">❌ Reject</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('loadAdminApprovals error:', err);
    showToast(err.message, 'error');
  }
}

async function adminApproveAccount(userId) {
  try {
    const res = await api(`/api/admin/approve-account/${userId}`, { method: 'POST' });
    showToast(res.message || 'Account officially approved!', 'success');
    loadAdminApprovals();
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminRejectAccount(userId) {
  const reason = prompt('Reason for rejecting account registration:', 'Invalid registration document or jurisdiction.');
  if (reason === null) return;
  try {
    const res = await api(`/api/admin/reject-account/${userId}`, {
      method: 'POST',
      body: JSON.stringify({ reason })
    });
    showToast(res.message || 'Account rejected.', 'info');
    loadAdminApprovals();
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminLinks() {
  try {
    const res = await api('/api/admin/parent-links');
    const links = res.links || [];
    const tbody = document.getElementById('admin-links-tbody');
    if (!tbody) return;

    if (links.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:24px;">No parent-student links configured yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = links.map(l => `
      <tr>
        <td><strong>${l.parent_name || 'Parent'}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${l.parent_email || ''}</div></td>
        <td><strong>${l.student_name || 'Student'}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${l.student_email || ''}</div></td>
        <td>${l.school_name || 'KV No. 1 Simrol'}</td>
        <td><span class="status-pill accepted">${l.relationship || 'Guardian'}</span></td>
        <td><span class="status-pill verified">✅ Linked &amp; Verified</span></td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('loadAdminLinks error:', err);
  }
}

async function loadAdminUsers() {
  const roleFilter = document.getElementById('admin-filter-user-role')?.value || '';
  try {
    const url = roleFilter ? `/api/admin/users?role=${roleFilter}` : '/api/admin/users';
    const res = await api(url);
    const users = res.users || [];
    const tbody = document.getElementById('admin-users-tbody');
    if (!tbody) return;

    if (users.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:20px;">No users found for selected role.</td></tr>`;
      return;
    }

    tbody.innerHTML = users.map(u => `
      <tr>
        <td><strong>${u.full_name}</strong><br><small style="color:var(--text-muted);">${u.city || 'Indore'}</small></td>
        <td><small>${u.email}</small></td>
        <td><small>${u.mobile || '—'}</small></td>
        <td><span class="status-pill scheduled">${(u.role || '').toUpperCase()}</span></td>
        <td><span class="status-pill ${u.status === 'active' ? 'verified' : 'submitted'}">${u.status || 'active'}</span></td>
        <td><small>⭐ ${u.xp || 0} XP &bull; 💰 ${u.reward_points || 0}</small></td>
        <td>
          <div style="display:flex; gap:6px; align-items:center;">
            <select class="form-select" style="padding:3px 6px; font-size:0.72rem;" onchange="changeUserRole('${u.id}', this.value)">
              <option value="student" ${u.role === 'student' ? 'selected' : ''}>Student</option>
              <option value="parent" ${u.role === 'parent' ? 'selected' : ''}>Parent</option>
              <option value="teacher" ${u.role === 'teacher' || u.role === 'school' ? 'selected' : ''}>Teacher</option>
              <option value="organisation" ${u.role === 'organisation' || u.role === 'authority' ? 'selected' : ''}>Organisation</option>
              <option value="citizen" ${u.role === 'citizen' || u.role === 'local_user' ? 'selected' : ''}>Citizen</option>
              <option value="admin" ${u.role === 'admin' ? 'selected' : ''}>Admin</option>
            </select>
            <button class="${u.status === 'suspended' ? 'btn-primary' : 'btn-danger'}" 
                    style="padding:3px 6px; font-size:0.72rem;" 
                    onclick="toggleUserStatus('${u.id}', '${u.status === 'suspended' ? 'active' : 'suspended'}')">
              ${u.status === 'suspended' ? 'Activate' : 'Suspend'}
            </button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load users: ' + err.message, 'error');
  }
}

async function changeUserRole(userId, newRole) {
  try {
    const res = await api(`/api/admin/users/${userId}/role`, {
      method: 'PUT',
      body: JSON.stringify({ role: newRole })
    });
    showToast(res.message, 'success');
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function toggleUserStatus(userId, newStatus) {
  try {
    const res = await api(`/api/admin/users/${userId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus })
    });
    showToast(res.message, 'success');
    loadAdminUsers();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminAuthorities() {
  try {
    const res = await api('/api/admin/authorities');
    const authorities = res.authorities || [];
    const tbody = document.getElementById('admin-authorities-tbody');
    if (!tbody) return;

    tbody.innerHTML = authorities.map(a => `
      <tr>
        <td><strong>${a.name}</strong></td>
        <td><span class="status-pill verified">${a.category_handled}</span></td>
        <td>${a.contact_person}</td>
        <td><small>${a.phone}<br>${a.email}</small></td>
        <td><small>${Array.isArray(a.service_areas) ? a.service_areas.join(', ') : a.service_areas}</small></td>
        <td><span class="status-pill verified">${a.status}</span></td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load authorities: ' + err.message, 'error');
  }
}

async function loadAdminSettings() {
  try {
    const res = await api('/api/admin/settings');
    const settings = res.settings || {};
    const rates = settings.reward_rates || {};
    const xp = settings.xp_rates || {};

    document.getElementById('setting-rate-non-agri').value = rates['cat-non-agri'] || 10;
    document.getElementById('setting-rate-agri').value = rates['cat-agri'] || 8;
    document.getElementById('setting-rate-ewaste').value = rates['cat-ewaste'] || 50;
    document.getElementById('setting-xp-reg').value = xp.registration || 20;
  } catch (err) {
    console.error('Failed to load settings', err);
  }
}

async function handleAdminSettingsSave(e) {
  e.preventDefault();
  const nonAgri = parseInt(document.getElementById('setting-rate-non-agri').value, 10);
  const agri = parseInt(document.getElementById('setting-rate-agri').value, 10);
  const ewaste = parseInt(document.getElementById('setting-rate-ewaste').value, 10);
  const regXp = parseInt(document.getElementById('setting-xp-reg').value, 10);

  try {
    const res = await api('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify({
        reward_rates: {
          'cat-non-agri': nonAgri,
          'cat-agri': agri,
          'cat-ewaste': ewaste
        },
        xp_rates: {
          registration: regXp
        }
      })
    });
    showToast(res.message, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadAdminAudit() {
  try {
    const res = await api('/api/admin/audit-logs');
    const logs = res.logs || [];
    const tbody = document.getElementById('admin-audit-tbody');
    if (!tbody) return;

    tbody.innerHTML = logs.map(l => `
      <tr>
        <td><small>${new Date(l.created_at).toLocaleString()}</small></td>
        <td><strong>${l.actor_name}</strong></td>
        <td><span class="status-pill scheduled">${l.action}</span></td>
        <td>${l.details}</td>
        <td><small>${l.ip}</small></td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('Failed to load audit logs', err);
  }
}

function openBroadcastModal() {
  const msg = prompt('Enter system-wide announcement message to all users:');
  if (!msg) return;

  api('/api/admin/broadcast', {
    method: 'POST',
    body: JSON.stringify({
      title: 'Official Platform Announcement',
      message: msg,
      target_role: 'all'
    })
  }).then(res => {
    showToast(res.message, 'success');
    loadNotifications();
  }).catch(err => showToast(err.message, 'error'));
}

// ============================================================================
// PROFILE & NOTIFICATIONS
// ============================================================================

async function handleProfileUpdate(e) {
  e.preventDefault();
  const full_name = document.getElementById('prof-name').value.trim();
  const mobile = document.getElementById('prof-mobile').value.trim();
  const address = document.getElementById('prof-address').value.trim();
  const city = document.getElementById('prof-city').value.trim();
  const pincode = document.getElementById('prof-pincode').value.trim();

  try {
    const res = await api('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify({ full_name, mobile, address, city, pincode })
    });
    STATE.user = res.user;
    updateUserUI();
    showToast(res.message, 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadNotifications() {
  if (!STATE.token) return;
  try {
    const res = await api('/api/notifications');
    const list = res.notifications || [];
    const unread = res.unread_count || 0;

    const badge = document.getElementById('notif-badge');
    if (badge) badge.style.display = unread > 0 ? 'block' : 'none';

    const notifList = document.getElementById('notif-list');
    if (notifList) {
      if (list.length === 0) {
        notifList.innerHTML = `<div style="font-size:0.8rem; color:var(--text-muted); text-align:center; padding:12px;">No notifications.</div>`;
      } else {
        notifList.innerHTML = list.slice(0, 8).map(n => `
          <div style="padding:8px; border-radius:var(--radius-sm); background:${n.read ? 'transparent' : 'var(--bg-surface-elevated)'}; border-left:3px solid ${n.read ? 'transparent' : 'var(--primary-500)'};">
            <div style="font-size:0.82rem; font-weight:700;">${n.title}</div>
            <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">${n.message}</div>
            <div style="font-size:0.68rem; color:var(--text-dim); margin-top:4px;">${new Date(n.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
          </div>
        `).join('');
      }
    }
  } catch (err) {
    console.warn('Notifications load failed', err);
  }
}

function toggleNotificationsDropdown() {
  const d = document.getElementById('notif-dropdown');
  if (d) {
    const isOpen = d.style.display === 'block';
    d.style.display = isOpen ? 'none' : 'block';
    if (!isOpen) loadNotifications();
  }
}

async function markAllNotifsRead() {
  try {
    await api('/api/notifications/read-all', { method: 'POST' });
    loadNotifications();
  } catch (err) {
    console.error(err);
  }
}

// ============================================================================
// ROLE 1: STUDENT DASHBOARD & MISSIONS
// ============================================================================

async function loadStudentDashboard() {
  try {
    const res = await api('/api/student/dashboard');
    const { student, team, task, month_standings, activities, badges } = res;
    
    // Fill student info
    if (student) {
      const nameEl = document.getElementById('stu-name');
      if (nameEl) nameEl.textContent = student.full_name;
      const schoolEl = document.getElementById('stu-school');
      if (schoolEl) schoolEl.textContent = student.school_name || 'Kendriya Vidyalaya No. 1, Simrol';
      const classEl = document.getElementById('stu-class');
      if (classEl) classEl.textContent = `${student.class_name || student.class_grade || 'Class 10'}${student.section || 'A'}`;
      const rollEl = document.getElementById('stu-roll');
      if (rollEl) rollEl.textContent = student.roll_number || student.roll_no || '102';
      const xpEl = document.getElementById('stu-xp');
      if (xpEl) xpEl.textContent = student.xp || 0;
    }

    // Fill team info
    if (team) {
      const teamNameEl = document.getElementById('stu-team-name');
      if (teamNameEl) teamNameEl.textContent = `${team.name.toUpperCase()}`;
      const leaderEl = document.getElementById('stu-team-leader');
      if (leaderEl) leaderEl.textContent = `Leader: ${team.leader || 'Assigned Student'}`;
      const rankEl = document.getElementById('stu-team-rank');
      if (rankEl) rankEl.textContent = `#${team.rank || 1}`;
      const scoreEl = document.getElementById('stu-team-score');
      if (scoreEl) scoreEl.textContent = team.total_score || team.cumulative_score || 0;
    }

    // Fill current task
    if (task) {
      const taskEl = document.getElementById('stu-current-task');
      if (taskEl) taskEl.textContent = `Week ${task.week}: ${task.task_category} (${task.task_name})`;
      const catInput = document.getElementById('act-task-category');
      if (catInput) catInput.value = task.task_name || task.task_category;
    }

    // Verified count
    const verifiedCount = (activities || []).filter(a => a.status === 'Verified').length;
    const verifiedActsEl = document.getElementById('stu-verified-acts');
    if (verifiedActsEl) verifiedActsEl.textContent = verifiedCount;

    // Badges
    const badgeContainer = document.getElementById('stu-badges-container');
    if (badgeContainer) {
      const allBadges = badges && badges.length ? badges : [
        { icon: '🌱', name: 'Eco Cadet', desc: 'Enrolled in Vidyalaya challenge' },
        { icon: '🛡️', name: 'Green Warrior', desc: 'Completed verified missions' },
        { icon: '📸', name: 'Visual Verifier', desc: 'Submitted verified before/after proof' },
        { icon: '💧', name: 'Water Steward', desc: 'Maintained garden conservation' }
      ];
      badgeContainer.innerHTML = allBadges.map(b => `
        <div class="badge-achievement-pill" title="${b.desc}">
          <span style="font-size:1.3rem;">${b.icon}</span>
          <div>
            <div style="font-weight:700; font-size:0.82rem; color:var(--text-main);">${b.name}</div>
            <div style="font-size:0.68rem; color:var(--text-muted);">${b.desc}</div>
          </div>
        </div>
      `).join('');
    }

    // Activities Table
    const tbody = document.getElementById('stu-activities-tbody');
    if (tbody) {
      if (!activities || activities.length === 0) {
        tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">No activities submitted yet this month. Click "+ Submit Weekly Environmental Task" above to log your mission!</td></tr>`;
      } else {
        tbody.innerHTML = activities.map(a => `
          <tr>
            <td>
              <strong>Week ${a.week || 4}</strong>
              <div style="font-size:0.75rem; color:var(--text-muted);">${a.activity_date || new Date(a.created_at).toLocaleDateString()}</div>
            </td>
            <td><span class="status-pill scheduled">${a.task_category || 'Environmental Task'}</span></td>
            <td>
              <strong>${a.title}</strong>
              <div style="font-size:0.75rem; color:var(--text-muted); max-width:260px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${a.description || ''}</div>
            </td>
            <td>
              <div class="before-after-container">
                <div>
                  <div class="before-after-label">BEFORE</div>
                  ${a.before_photo ? `<a href="${a.before_photo}" target="_blank"><img class="before-after-thumb" src="${a.before_photo}" alt="Before" /></a>` : '<span style="font-size:0.75rem; color:var(--text-muted);">None</span>'}
                </div>
                <div>
                  <div class="before-after-label">AFTER</div>
                  ${a.after_photo ? `<a href="${a.after_photo}" target="_blank"><img class="before-after-thumb" src="${a.after_photo}" alt="After" /></a>` : '<span style="font-size:0.75rem; color:var(--text-muted);">None</span>'}
                </div>
              </div>
            </td>
            <td>${statusBadgeHtml(a.status)}</td>
            <td>
              <div style="font-size:0.8rem; font-style:italic; color:var(--text-muted);">
                ${a.teacher_remarks || a.teacher_feedback ? `"${a.teacher_remarks || a.teacher_feedback}"` : (a.status === 'Verified' ? `Verified (+${a.points_awarded || 20} XP)` : 'Pending teacher review')}
              </div>
            </td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    console.error('loadStudentDashboard error:', err);
    showToast('Failed to load student dashboard: ' + err.message, 'error');
  }
}

function openStudentActivityModal() {
  const modal = document.getElementById('modal-student-activity');
  if (modal) {
    modal.classList.add('active');
    const dateInput = document.getElementById('act-date');
    if (dateInput && !dateInput.value) {
      dateInput.value = new Date().toISOString().split('T')[0];
    }
    const catInput = document.getElementById('act-task-category');
    if (catInput && !catInput.value) {
      catInput.value = 'Task 1: Plantation & Watering';
    }
  }
}

function closeStudentActivityModal() {
  const modal = document.getElementById('modal-student-activity');
  if (modal) modal.classList.remove('active');
}

async function handleStudentActivitySubmit(e) {
  e.preventDefault();
  const week = document.getElementById('act-week').value;
  const activity_date = document.getElementById('act-date').value;
  const task_category = document.getElementById('act-task-category').value;
  const title = document.getElementById('act-title').value.trim();
  const description = document.getElementById('act-desc').value.trim();
  const beforeFile = document.getElementById('act-before-photo').files[0];
  const afterFile = document.getElementById('act-after-photo').files[0];

  const fd = new FormData();
  fd.append('week', week);
  fd.append('activity_date', activity_date);
  fd.append('task_category', task_category);
  fd.append('activity_title', title);
  fd.append('description', description);
  if (beforeFile) fd.append('before_photo', beforeFile);
  if (afterFile) fd.append('after_photo', afterFile);

  try {
    const res = await api('/api/student/submit-activity', {
      method: 'POST',
      body: fd
    });
    showToast(res.message || 'Environmental task submitted for teacher verification!', 'success');
    closeStudentActivityModal();
    document.getElementById('form-student-activity').reset();
    loadStudentDashboard();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// ============================================================================
// ROLE 2: PARENT DASHBOARD
// ============================================================================

async function loadParentDashboard() {
  try {
    const res = await api('/api/parent/dashboard');
    const { parent, children, announcements } = res;

    const nameEl = document.getElementById('par-name');
    if (nameEl && parent) nameEl.textContent = parent.full_name;

    const container = document.getElementById('par-children-container');
    if (container) {
      if (!children || children.length === 0) {
        container.innerHTML = `
          <div class="prithvi-card" style="text-align:center; padding:32px;">
            <div style="font-size:2.5rem; margin-bottom:12px;">👨‍👩‍👧</div>
            <h3 style="font-size:1.1rem; font-weight:700;">No Children Linked Yet</h3>
            <p style="color:var(--text-muted); font-size:0.85rem; max-width:480px; margin:8px auto 16px;">
              Your parent account requires institutional linking to your student cadet. School administrators verify family details to protect student privacy.
            </p>
            <span class="status-pill scheduled">Verification Pending with Vidyalaya Administration</span>
          </div>
        `;
      } else {
        container.innerHTML = children.map(c => `
          <div class="child-family-card prithvi-card" style="margin-bottom:24px;">
            <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:16px; margin-bottom:16px; padding-bottom:12px; border-bottom:1px solid var(--border-subtle);">
              <div style="display:flex; align-items:center; gap:14px;">
                <div class="user-avatar-circle" style="width:48px; height:48px; font-size:1.3rem; background:linear-gradient(135deg, var(--primary-500), #3b82f6);">
                  ${c.full_name ? c.full_name[0] : 'S'}
                </div>
                <div>
                  <h3 style="font-size:1.2rem; font-weight:800; margin:0;">${c.full_name}</h3>
                  <div style="color:var(--text-muted); font-size:0.82rem;">
                    ${c.school_name || 'KV No. 1 Simrol'} &bull; ${c.class_name || c.class_grade || 'Class 10'}${c.section || 'A'} &bull; Roll: ${c.roll_number || c.roll_no || '102'}
                  </div>
                </div>
              </div>
              <div style="display:flex; gap:10px; align-items:center;">
                <span class="status-pill verified">Relationship: ${c.relationship || 'Child'}</span>
                <span class="status-pill accepted">Team: ${c.team ? c.team.name : 'Green Guardians'}</span>
              </div>
            </div>

            <div class="stats-grid-4" style="margin-bottom:16px;">
              <div class="metric-card" style="padding:12px;">
                <div class="metric-label" style="font-size:0.75rem;">Assigned Team</div>
                <div style="font-weight:700; font-size:0.95rem;">${c.team ? c.team.name : 'Team A'}</div>
              </div>
              <div class="metric-card" style="padding:12px;">
                <div class="metric-label" style="font-size:0.75rem;">Total Experience</div>
                <div style="font-weight:800; font-size:1.1rem; color:var(--primary-500);">${c.xp || 0} XP</div>
              </div>
              <div class="metric-card" style="padding:12px;">
                <div class="metric-label" style="font-size:0.75rem;">Verified Missions</div>
                <div style="font-weight:800; font-size:1.1rem;">${(c.activities || []).filter(a => a.status === 'Verified').length}</div>
              </div>
              <div class="metric-card" style="padding:12px;">
                <div class="metric-label" style="font-size:0.75rem;">Credibility Level</div>
                <div style="font-weight:700; font-size:0.95rem; color:#10b981;">Cadet Level 2</div>
              </div>
            </div>

            <div>
              <h4 style="font-size:0.95rem; font-weight:700; margin-bottom:10px;">📸 Recent Environmental Activity Submissions</h4>
              ${(!c.activities || c.activities.length === 0) ? `
                <div style="font-size:0.82rem; color:var(--text-muted); padding:12px; background:var(--bg-surface-elevated); border-radius:var(--radius-sm);">
                  No activities submitted yet for this month.
                </div>
              ` : `
                <div class="table-responsive">
                  <table class="data-table" style="font-size:0.82rem;">
                    <thead>
                      <tr>
                        <th>Date &amp; Week</th>
                        <th>Task Title</th>
                        <th>Evidence</th>
                        <th>Status</th>
                        <th>Teacher Evaluation</th>
                      </tr>
                    </thead>
                    <tbody>
                      ${c.activities.map(a => `
                        <tr>
                          <td><strong>Week ${a.week || 4}</strong><div style="font-size:0.72rem; color:var(--text-muted);">${a.activity_date || ''}</div></td>
                          <td><strong>${a.title}</strong></td>
                          <td>
                            <div class="before-after-container">
                              <div><div class="before-after-label">BEFORE</div>${a.before_photo ? `<a href="${a.before_photo}" target="_blank"><img class="before-after-thumb" src="${a.before_photo}" alt="Before" /></a>` : '—'}</div>
                              <div><div class="before-after-label">AFTER</div>${a.after_photo ? `<a href="${a.after_photo}" target="_blank"><img class="before-after-thumb" src="${a.after_photo}" alt="After" /></a>` : '—'}</div>
                            </div>
                          </td>
                          <td>${statusBadgeHtml(a.status)}</td>
                          <td><span style="font-style:italic;">${a.teacher_remarks || a.teacher_feedback || (a.status === 'Verified' ? 'Approved by Teacher' : 'Pending Review')}</span></td>
                        </tr>
                      `).join('')}
                    </tbody>
                  </table>
                </div>
              `}
            </div>
          </div>
        `).join('');
      }
    }

    // Announcements
    const notifContainer = document.getElementById('par-announcements-list');
    if (notifContainer) {
      const items = announcements && announcements.length ? announcements : [
        { title: 'Vidyalaya Monthly Clean Air Drive', message: 'All students are encouraged to document bare soil mulching and morning dust dampening before Dec 5.', created_at: new Date().toISOString() },
        { title: 'Parent-Teacher Eco Meet Scheduled', message: 'Join us on Saturday at 11 AM to review Team standings and the Vidyalaya eco championship.', created_at: new Date().toISOString() }
      ];
      notifContainer.innerHTML = items.map(n => `
        <div style="padding:12px; background:var(--bg-surface-elevated); border-left:4px solid var(--primary-500); border-radius:var(--radius-sm); margin-bottom:8px;">
          <div style="font-weight:700; font-size:0.9rem;">${n.title}</div>
          <div style="font-size:0.82rem; color:var(--text-muted); margin-top:2px;">${n.message}</div>
          <div style="font-size:0.7rem; color:var(--text-dim); margin-top:4px;">${new Date(n.created_at).toLocaleDateString()}</div>
        </div>
      `).join('');
    }
  } catch (err) {
    console.error('loadParentDashboard error:', err);
    showToast('Failed to load parent dashboard: ' + err.message, 'error');
  }
}

// ============================================================================
// ROLE 3: TEACHER MANAGEMENT & REVIEW
// ============================================================================

function switchTeacherTab(subtab) {
  const tabs = ['standings', 'review', 'rotation', 'roster'];
  tabs.forEach(t => {
    const pane = document.getElementById(`teach-subtab-${t}`);
    const btn = document.getElementById(`btn-teach-tab-${t}`);
    if (pane) pane.style.display = (t === subtab) ? 'block' : 'none';
    if (btn) {
      if (t === subtab) btn.classList.add('active');
      else btn.classList.remove('active');
    }
  });

  if (subtab === 'review') loadTeacherSubmissions();
  else if (subtab === 'roster') loadTeacherRoster();
  else if (subtab === 'rotation') loadSchoolData();
  else if (subtab === 'standings') loadSchoolData();
}

async function loadTeacherSubmissions() {
  try {
    const res = await api('/api/school/student-submissions');
    const list = res.submissions || [];
    const tbody = document.getElementById('teach-submissions-tbody');
    if (!tbody) return;

    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">No student submissions pending review. All activities verified!</td></tr>`;
      return;
    }

    tbody.innerHTML = list.map(s => `
      <tr>
        <td>
          <strong>${s.student_name || 'Cadet'}</strong>
          <div style="font-size:0.75rem; color:var(--text-muted);">${s.school_name || 'KV No. 1 Simrol'}</div>
        </td>
        <td>
          <span class="status-pill accepted">${s.team_name || 'Team A'}</span>
          <div style="font-size:0.75rem; color:var(--text-muted); margin-top:2px;">Week ${s.week || 4}</div>
        </td>
        <td>
          <strong>${s.title}</strong>
          <div style="font-size:0.75rem; color:var(--text-muted); max-width:240px;">${s.description || ''}</div>
        </td>
        <td>
          <div class="before-after-container">
            <div><div class="before-after-label">BEFORE</div>${s.before_photo ? `<a href="${s.before_photo}" target="_blank"><img class="before-after-thumb" src="${s.before_photo}" alt="Before" /></a>` : '—'}</div>
            <div><div class="before-after-label">AFTER</div>${s.after_photo ? `<a href="${s.after_photo}" target="_blank"><img class="before-after-thumb" src="${s.after_photo}" alt="After" /></a>` : '—'}</div>
          </div>
        </td>
        <td>${statusBadgeHtml(s.status)}</td>
        <td>
          <div style="display:flex; gap:6px; flex-direction:column;">
            <button class="btn-primary" style="padding:4px 8px; font-size:0.75rem;" onclick="verifyStudentActivity('${s.id}', 'Verified', 25)">✅ Verify (+25 XP)</button>
            <button class="btn-secondary" style="padding:4px 8px; font-size:0.75rem;" onclick="verifyStudentActivity('${s.id}', 'Rejected', 0)">❌ Reject</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('loadTeacherSubmissions error:', err);
    showToast(err.message, 'error');
  }
}

async function verifyStudentActivity(activityId, status, points = 25) {
  const remarks = prompt(status === 'Verified' ? 'Teacher commendation remarks:' : 'Reason for rejection:', status === 'Verified' ? 'Excellent photographic evidence and thorough environmental restoration.' : 'Insufficient before/after photo documentation.');
  if (remarks === null) return;

  try {
    const res = await api(`/api/school/verify-activity/${activityId}`, {
      method: 'POST',
      body: JSON.stringify({ status, points_awarded: points, teacher_remarks: remarks })
    });
    showToast(res.message || 'Activity verification recorded!', 'success');
    loadTeacherSubmissions();
    loadSchoolData();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function loadTeacherRoster() {
  try {
    const res = await api('/api/school/students-roster');
    const students = res.students || [];
    const tbody = document.getElementById('teach-roster-tbody');
    if (!tbody) return;

    if (students.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">No students enrolled yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = students.map(st => `
      <tr>
        <td><strong>${st.full_name || st.name}</strong><div style="font-size:0.72rem; color:var(--text-muted);">${st.email}</div></td>
        <td>${st.class_name || st.class_grade || 'Class 10'}${st.section || 'A'}</td>
        <td>${st.roll_number || st.roll_no || '101'}</td>
        <td><span class="status-pill accepted">${st.team_name || 'Green Guardians'}</span></td>
        <td><strong>${st.xp || 0} XP</strong></td>
        <td>🌱 🛡️ 📸</td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('loadTeacherRoster error:', err);
  }
}

async function openAddStudentModal() {
  const name = prompt('Enter Student Full Name:');
  if (!name) return;
  const email = prompt('Enter Student Email:', `${name.toLowerCase().replace(/\s+/g, '')}@student.prithvi.org`);
  if (!email) return;
  const roll = prompt('Enter Roll Number:', '105');
  const team = prompt('Assign to Team (Team A – Green Guardians, Team B – Dust Busters, Team C – Waste Management, Team D – Smoke Prevention):', 'Team A – Green Guardians');

  try {
    const res = await api('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        role: 'student',
        full_name: name,
        email: email,
        mobile: '9876543' + Math.floor(100 + Math.random() * 900),
        password: 'Password@123',
        confirm_password: 'Password@123',
        school_name: 'Kendriya Vidyalaya No. 1, Simrol',
        class_name: 'Class 10',
        section: 'A',
        roll_number: roll,
        team_name: team,
        parent_contact: '9826011111'
      })
    });
    showToast(`Student ${name} successfully enrolled!`, 'success');
    loadTeacherRoster();
  } catch (err) {
    showToast(err.message, 'error');
  }
}
