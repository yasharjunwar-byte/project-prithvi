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
    let data;
    const contentType = res.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      data = await res.json();
    } else {
      const text = await res.text();
      try {
        data = JSON.parse(text);
      } catch (e) {
        data = { success: res.ok, message: text && text.length < 120 ? text : `Server returned status ${res.status}` };
      }
    }
    if (!res.ok) {
      throw new Error(data.message || data.error || `Request failed with status ${res.status}`);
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

function escapeHtml(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

function formatRoleName(role) {
  const map = {
    all: 'All Roles (Community)',
    admin: 'Administrator',
    student: 'Student',
    teacher: 'Teacher / Educator',
    parent: 'Parent / Guardian',
    corporation: 'Collection Partner',
    user: 'Citizen',
    local_user: 'Citizen'
  };
  return map[role] || role;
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
      if (data.must_change_password) {
        openForcePasswordChangeModal();
      }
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
  const landing = document.getElementById('view-landing');
  const app = document.getElementById('view-app');
  const gallery = document.getElementById('view-gallery');
  if (landing) landing.style.display = 'block';
  if (app) app.style.display = 'none';
  if (gallery) gallery.style.display = 'none';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  loadPublicContent();
}

function showGalleryView() {
  const landing = document.getElementById('view-landing');
  const app = document.getElementById('view-app');
  const gallery = document.getElementById('view-gallery');
  if (landing) landing.style.display = 'none';
  if (app) app.style.display = 'none';
  if (gallery) gallery.style.display = 'block';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  loadFullGallery('all');
}

function showAppShell() {
  const landing = document.getElementById('view-landing');
  const app = document.getElementById('view-app');
  const gallery = document.getElementById('view-gallery');
  if (landing) landing.style.display = 'none';
  if (gallery) gallery.style.display = 'none';
  if (app) app.style.display = 'flex';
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

    if (res.must_change_password) {
      showAppShell();
      updateUserUI();
      openForcePasswordChangeModal();
      return;
    }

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
      'box': '📦',
      'chocolate': '🍫',
      'candy': '🍬',
      'sweets': '🍫'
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
// ADMIN MASTER CONTROL PANEL & COMPREHENSIVE CMS
// ============================================================================

function switchAdminSubtab(subtab) {
  const tabs = ['overview', 'announcements', 'users', 'records', 'approvals', 'activities', 'founders', 'gallery', 'milestones', 'achievements', 'cms', 'settings', 'audit'];
  tabs.forEach(k => {
    const tabEl = document.getElementById(`admin-subtab-${k}`);
    const btnEl = document.getElementById(`btn-admin-tab-${k}`);
    if (tabEl) tabEl.style.display = (k === subtab) ? 'block' : 'none';
    if (btnEl) {
      if (k === subtab) btnEl.classList.add('active');
      else btnEl.classList.remove('active');
    }
  });

  if (subtab === 'overview') loadAdminOverview();
  else if (subtab === 'announcements') loadAdminAnnouncements();
  else if (subtab === 'users') loadAdminUsers();
  else if (subtab === 'records') loadAdminRecords();
  else if (subtab === 'approvals') loadAdminApprovals();
  else if (subtab === 'activities') loadAdminActivities();
  else if (subtab === 'founders') loadAdminFounders();
  else if (subtab === 'gallery') loadAdminGallery();
  else if (subtab === 'milestones') loadAdminMilestones();
  else if (subtab === 'achievements') loadAdminAchievements();
  else if (subtab === 'cms') loadAdminSiteContent();
  else if (subtab === 'settings') loadAdminSettings();
  else if (subtab === 'audit') loadAdminAudit();
}

// Announcements Management (Admin Only)
async function loadAdminAnnouncements() {
  try {
    const res = await api('/api/admin/announcements');
    const announcements = res.announcements || [];
    const tbody = document.getElementById('admin-announcements-tbody');
    const countBadge = document.getElementById('admin-announcements-count');
    if (countBadge) countBadge.textContent = announcements.length;
    if (!tbody) return;

    if (announcements.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding:24px; color:var(--text-muted);">No announcements broadcasted yet. Click "📢 + New Broadcast" above to publish one.</td></tr>`;
      return;
    }

    tbody.innerHTML = announcements.map(a => `
      <tr>
        <td><strong>${a.title}</strong></td>
        <td><small>${a.date || (a.created_at ? new Date(a.created_at).toLocaleDateString() : 'Recent')}</small></td>
        <td><span class="status-pill ${a.target_role === 'all' ? 'accepted' : 'scheduled'}">${formatRoleName(a.target_role || 'all')}</span></td>
        <td style="max-width:320px; font-size:0.85rem; color:var(--text-subtle);">${escapeHtml(a.message || a.body || '')}</td>
        <td><small>${a.created_by || 'Admin'}</small></td>
        <td>
          <button class="btn-secondary" style="color:#ef4444; border-color:#fca5a5; font-size:0.8rem; padding:4px 10px;" onclick="adminDeleteAnnouncement('${a.id}', '${(a.title || '').replace(/'/g, "\\'")}')">
            🗑️ Delete
          </button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load announcements: ' + err.message, 'error');
  }
}

async function adminDeleteAnnouncement(id, title) {
  if (!confirm(`Are you sure you want to permanently delete the announcement "${title}"?\n\nThis will remove it from all stakeholder dashboards and clear its notifications.`)) {
    return;
  }
  try {
    const res = await api(`/api/admin/announcements/${id}`, { method: 'DELETE' });
    showToast(res.message || 'Announcement deleted successfully.', 'success');
    loadAdminAnnouncements();
    if (typeof loadNotifications === 'function') loadNotifications();
    if (typeof loadParentDashboard === 'function' && STATE.activeTab === 'parent-dash') loadParentDashboard();
  } catch (err) {
    showToast(err.message || 'Failed to delete announcement.', 'error');
  }
}

async function loadAdminData() {
  switchAdminSubtab('overview');
}

// 1. Admin Overview
async function loadAdminOverview() {
  try {
    const statsRes = await api('/api/admin/stats');
    const s = statsRes.stats || {};

    const elUsers = document.getElementById('admin-metric-users');
    if (elUsers) elUsers.textContent = s.total_users || 0;

    const elWaste = document.getElementById('admin-metric-waste');
    if (elWaste) elWaste.textContent = `${(s.total_waste_kg || 0).toFixed(1)} kg`;

    const elReqs = document.getElementById('admin-metric-requests');
    if (elReqs) elReqs.textContent = s.total_waste_requests || 0;

    const elPend = document.getElementById('admin-metric-pending');
    if (elPend) elPend.textContent = s.pending_requests_count || 0;

    const elAct = document.getElementById('admin-metric-activities');
    if (elAct) elAct.textContent = s.total_student_activities || 0;

    const elAuth = document.getElementById('admin-metric-authorities');
    if (elAuth) elAuth.textContent = s.authorities_count || 0;

    // Load recent audit logs
    const auditRes = await api('/api/admin/audit-logs');
    const logs = (auditRes.logs || []).slice(0, 8);
    const tbody = document.getElementById('admin-overview-audit-tbody');
    if (tbody) {
      if (logs.length === 0) {
        tbody.innerHTML = `<tr><td colspan="4" style="text-align:center; color:var(--text-muted); padding:16px;">No recent audit actions logged.</td></tr>`;
      } else {
        tbody.innerHTML = logs.map(l => `
          <tr>
            <td><small>${new Date(l.created_at || l.timestamp).toLocaleString()}</small></td>
            <td><strong>${l.actor_name || 'Admin'}</strong></td>
            <td><span class="status-pill scheduled">${l.action}</span></td>
            <td><small>${l.details}</small></td>
          </tr>
        `).join('');
      }
    }
  } catch (err) {
    console.error('loadAdminOverview error:', err);
  }
}

// 2. User Management (CRUD)
async function loadAdminUsers() {
  const roleFilter = document.getElementById('admin-filter-user-role')?.value || '';
  const search = document.getElementById('admin-search-users')?.value || '';
  try {
    let url = '/api/admin/users?';
    if (roleFilter) url += `role=${encodeURIComponent(roleFilter)}&`;
    if (search) url += `q=${encodeURIComponent(search)}&`;

    const res = await api(url);
    const users = res.users || [];
    const tbody = document.getElementById('admin-users-tbody');
    if (!tbody) return;

    if (users.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:24px;">No user accounts match the selected criteria.</td></tr>`;
      return;
    }

    tbody.innerHTML = users.map(u => `
      <tr>
        <td>
          <strong>${u.full_name}</strong>
          ${u.super_admin ? '<span class="status-pill accepted" style="margin-left:6px; font-size:0.7rem;">👑 Super Admin</span>' : ''}
          <div style="font-size:0.75rem; color:var(--text-muted);">${u.city || ''} ${u.pincode ? `(${u.pincode})` : ''}</div>
        </td>
        <td><small>${u.email}</small></td>
        <td><small>${u.mobile || '—'}</small></td>
        <td><span class="status-pill scheduled">${(u.role || '').toUpperCase()}</span></td>
        <td><span class="status-pill ${u.status === 'active' ? 'verified' : 'submitted'}">${u.status || 'active'}</span></td>
        <td><small>${new Date(u.created_at).toLocaleDateString()}</small></td>
        <td>
          <div style="display:flex; gap:6px; align-items:center; flex-wrap:wrap;">
            <button class="btn-secondary" style="padding:3px 8px; font-size:0.75rem;" onclick="openAdminEditUserModal('${u.id}')">✏️ Edit</button>
            <button class="${u.status === 'suspended' ? 'btn-primary' : 'btn-secondary'}" style="padding:3px 8px; font-size:0.75rem;" onclick="adminToggleUserStatus('${u.id}', '${u.status === 'suspended' ? 'active' : 'suspended'}')">
              ${u.status === 'suspended' ? 'Activate' : 'Suspend'}
            </button>
            ${!u.super_admin && u.id !== STATE.user?.id ? `<button class="btn-danger" style="padding:3px 8px; font-size:0.75rem;" onclick="adminDeleteUser('${u.id}', '${u.full_name}')">🗑️</button>` : ''}
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load users: ' + err.message, 'error');
  }
}

function openAdminAddUserModal() {
  document.getElementById('admin-user-modal-title').textContent = 'Add New Platform User';
  document.getElementById('admin-user-id').value = '';
  document.getElementById('admin-user-name').value = '';
  document.getElementById('admin-user-email').value = '';
  document.getElementById('admin-user-mobile').value = '';
  document.getElementById('admin-user-role').value = 'citizen';
  document.getElementById('admin-user-status').value = 'active';
  document.getElementById('admin-user-password').value = '';
  document.getElementById('admin-user-password').required = true;
  document.getElementById('admin-user-address').value = '';
  document.getElementById('modal-admin-user').classList.add('active');
}

async function openAdminEditUserModal(userId) {
  try {
    const res = await api('/api/admin/users');
    const user = (res.users || []).find(u => u.id === userId);
    if (!user) return showToast('User not found', 'error');

    document.getElementById('admin-user-modal-title').textContent = `Edit User: ${user.full_name}`;
    document.getElementById('admin-user-id').value = user.id;
    document.getElementById('admin-user-name').value = user.full_name || '';
    document.getElementById('admin-user-email').value = user.email || '';
    document.getElementById('admin-user-mobile').value = user.mobile || '';
    document.getElementById('admin-user-role').value = user.role || 'citizen';
    document.getElementById('admin-user-status').value = user.status || 'active';
    document.getElementById('admin-user-password').value = '';
    document.getElementById('admin-user-password').required = false;
    document.getElementById('admin-user-address').value = user.address || '';
    document.getElementById('modal-admin-user').classList.add('active');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function closeAdminUserModal() {
  document.getElementById('modal-admin-user').classList.remove('active');
}

async function handleAdminUserSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('admin-user-id').value;
  const full_name = document.getElementById('admin-user-name').value.trim();
  const email = document.getElementById('admin-user-email').value.trim();
  const mobile = document.getElementById('admin-user-mobile').value.trim();
  const role = document.getElementById('admin-user-role').value;
  const status = document.getElementById('admin-user-status').value;
  const password = document.getElementById('admin-user-password').value;
  const address = document.getElementById('admin-user-address').value.trim();

  try {
    if (id) {
      // Update
      const body = { full_name, mobile, role, status, address };
      if (password) body.reset_password = password;
      const res = await api(`/api/admin/users/${id}`, { method: 'PUT', body: JSON.stringify(body) });
      showToast(res.message || 'User updated successfully', 'success');
    } else {
      // Create
      const body = { full_name, email, mobile, role, status, password, address };
      const res = await api('/api/admin/users', { method: 'POST', body: JSON.stringify(body) });
      showToast(res.message || 'User created successfully', 'success');
    }
    closeAdminUserModal();
    loadAdminUsers();
    loadAdminOverview();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminToggleUserStatus(userId, newStatus) {
  try {
    const res = await api(`/api/admin/users/${userId}`, {
      method: 'PUT',
      body: JSON.stringify({ status: newStatus })
    });
    showToast(res.message || 'Status updated', 'success');
    loadAdminUsers();
    loadAdminOverview();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminDeleteUser(userId, name) {
  if (!confirm(`Are you sure you want to permanently delete account for "${name}"? This action cannot be undone.`)) return;
  try {
    const res = await api(`/api/admin/users/${userId}`, { method: 'DELETE' });
    showToast(res.message || 'User deleted', 'info');
    loadAdminUsers();
    loadAdminOverview();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 3. Waste Records Management (CRUD)
async function loadAdminRecords() {
  const category = document.getElementById('admin-filter-record-cat')?.value || '';
  const status = document.getElementById('admin-filter-record-status')?.value || '';
  const search = document.getElementById('admin-search-records')?.value || '';

  try {
    let url = '/api/admin/records?';
    if (category) url += `category=${encodeURIComponent(category)}&`;
    if (status) url += `status=${encodeURIComponent(status)}&`;
    if (search) url += `q=${encodeURIComponent(search)}&`;

    const res = await api(url);
    const records = res.records || [];
    const tbody = document.getElementById('admin-records-tbody');
    if (!tbody) return;

    if (records.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:24px;">No waste collection records found. Use "Log Waste Record" to add submissions.</td></tr>`;
      return;
    }

    tbody.innerHTML = records.map(r => `
      <tr>
        <td><strong>${r.id}</strong><div style="font-size:0.72rem; color:var(--text-muted);">${new Date(r.created_at).toLocaleDateString()}</div></td>
        <td><strong>${r.user_name || 'Citizen'}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${r.user_mobile || ''}</div></td>
        <td><span class="status-pill accepted">${r.category_name || 'Waste'}</span><div style="font-size:0.8rem; margin-top:2px;">${r.waste_type}</div></td>
        <td><strong>${r.estimated_qty} ${r.unit || 'kg'}</strong>${r.verified_qty ? `<div style="font-size:0.72rem; color:var(--primary-400);">Verified: ${r.verified_qty} ${r.unit}</div>` : ''}</td>
        <td><small>${r.city || 'Balaghat'} (${r.pincode || '481001'})</small></td>
        <td><span class="status-pill ${r.status === 'Verified' ? 'verified' : r.status === 'Scheduled' ? 'scheduled' : 'submitted'}">${r.status}</span></td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn-secondary" style="padding:3px 8px; font-size:0.75rem;" onclick="openAdminEditRecordModal('${r.id}')">✏️ Edit</button>
            <button class="btn-danger" style="padding:3px 8px; font-size:0.75rem;" onclick="adminDeleteRecord('${r.id}')">🗑️</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load waste records: ' + err.message, 'error');
  }
}

function openAdminAddRecordModal() {
  document.getElementById('admin-record-modal-title').textContent = 'Log Waste Collection Record';
  document.getElementById('admin-record-id').value = '';
  document.getElementById('admin-record-user').value = '';
  document.getElementById('admin-record-category').value = 'cat-non-agri';
  document.getElementById('admin-record-waste-type').value = '';
  document.getElementById('admin-record-qty').value = '';
  document.getElementById('admin-record-unit').value = 'kg';
  document.getElementById('admin-record-status').value = 'Verified';
  document.getElementById('admin-record-address').value = 'Balaghat';
  document.getElementById('modal-admin-record').classList.add('active');
}

async function openAdminEditRecordModal(recordId) {
  try {
    const res = await api('/api/admin/records');
    const record = (res.records || []).find(r => r.id === recordId);
    if (!record) return showToast('Record not found', 'error');

    document.getElementById('admin-record-modal-title').textContent = `Edit Record: ${record.id}`;
    document.getElementById('admin-record-id').value = record.id;
    document.getElementById('admin-record-user').value = record.user_name || '';
    document.getElementById('admin-record-category').value = record.category_id || 'cat-non-agri';
    document.getElementById('admin-record-waste-type').value = record.waste_type || '';
    document.getElementById('admin-record-qty').value = record.estimated_qty || '';
    document.getElementById('admin-record-unit').value = record.unit || 'kg';
    document.getElementById('admin-record-status').value = record.status || 'Verified';
    document.getElementById('admin-record-address').value = record.address || '';
    document.getElementById('modal-admin-record').classList.add('active');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function closeAdminRecordModal() {
  document.getElementById('modal-admin-record').classList.remove('active');
}

async function handleAdminRecordSubmit(e) {
  e.preventDefault();
  const id = document.getElementById('admin-record-id').value;
  const user_name = document.getElementById('admin-record-user').value.trim();
  const category_id = document.getElementById('admin-record-category').value;
  const category_name = category_id === 'cat-agri' ? 'Agricultural Waste' : category_id === 'cat-ewaste' ? 'E-Waste' : 'Non-Agricultural Waste';
  const waste_type = document.getElementById('admin-record-waste-type').value.trim();
  const estimated_qty = parseFloat(document.getElementById('admin-record-qty').value);
  const unit = document.getElementById('admin-record-unit').value;
  const status = document.getElementById('admin-record-status').value;
  const address = document.getElementById('admin-record-address').value.trim();

  try {
    if (id) {
      await api(`/api/admin/records/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ user_name, category_id, category_name, waste_type, estimated_qty, unit, status, address })
      });
      showToast('Record updated successfully', 'success');
    } else {
      await api('/api/admin/records', {
        method: 'POST',
        body: JSON.stringify({ user_name, category_id, category_name, waste_type, estimated_qty, unit, status, address })
      });
      showToast('Record created successfully', 'success');
    }
    closeAdminRecordModal();
    loadAdminRecords();
    loadAdminOverview();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminDeleteRecord(recordId) {
  if (!confirm(`Delete waste record ${recordId}?`)) return;
  try {
    await api(`/api/admin/records/${recordId}`, { method: 'DELETE' });
    showToast('Record deleted', 'info');
    loadAdminRecords();
    loadAdminOverview();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 4. Pending Approvals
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
        <td><span class="status-pill scheduled">${(item.org_type || item.role).toUpperCase()}</span></td>
        <td>
          <div>${item.email}</div>
          <div style="font-size:0.75rem; color:var(--text-muted);">${item.mobile}</div>
        </td>
        <td>${item.city || 'Balaghat'} (${item.pincode || '481001'})</td>
        <td><div style="font-family:monospace; font-size:0.8rem;">${item.org_reg_no || item.teacher_id || 'REG-PENDING'}</div></td>
        <td>
          <div style="display:flex; gap:6px;">
            <button class="btn-primary" style="padding:4px 10px; font-size:0.78rem;" onclick="adminApproveAccount('${item.id}')">✅ Approve</button>
            <button class="btn-danger" style="padding:4px 10px; font-size:0.78rem;" onclick="adminRejectAccount('${item.id}')">❌ Reject</button>
          </div>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminApproveAccount(userId) {
  try {
    const res = await api(`/api/admin/approve-account/${userId}`, { method: 'POST' });
    showToast(res.message || 'Account officially approved!', 'success');
    loadAdminApprovals();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminRejectAccount(userId) {
  const reason = prompt('Reason for rejecting account registration:', 'Invalid registration document or jurisdiction.');
  if (reason === null) return;
  try {
    const res = await api(`/api/admin/reject-account/${userId}`, { method: 'POST', body: JSON.stringify({ reason }) });
    showToast(res.message || 'Account rejected.', 'info');
    loadAdminApprovals();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 5. Environmental Activities
async function loadAdminActivities() {
  try {
    const res = await api('/api/admin/activities');
    const acts = res.activities || [];
    const tbody = document.getElementById('admin-activities-tbody');
    if (!tbody) return;

    if (acts.length === 0) {
      tbody.innerHTML = `<tr><td colspan="7" style="text-align:center; color:var(--text-muted); padding:24px;">No student environmental activities recorded yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = acts.map(a => `
      <tr>
        <td><strong>${a.student_name}</strong></td>
        <td><small>${a.school_name || 'PM SHRI KV Balaghat'}</small></td>
        <td><span class="status-pill accepted">${a.task_category}</span></td>
        <td><strong>${a.title}</strong><div style="font-size:0.75rem; color:var(--text-muted);">${a.description || ''}</div></td>
        <td><small>${a.completion_date || ''}</small></td>
        <td><span class="status-pill verified">${a.status || 'verified'}</span></td>
        <td>
          <button class="btn-danger" style="padding:3px 8px; font-size:0.75rem;" onclick="adminDeleteActivity('${a.id}')">🗑️ Delete</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAdminAddActivityModal() {
  const title = prompt('Activity Title (e.g. Campus Sapling Care):');
  if (!title) return;
  const student = prompt('Student Name:', 'Student Innovator');
  const cat = prompt('Task Category (Task 1: Plantation and Watering, Task 2: Dust Control, Task 3: Proper Garbage Disposal, Task 4: Smoke and Burning Prevention):', 'Task 1: Plantation and Watering');

  api('/api/admin/activities', {
    method: 'POST',
    body: JSON.stringify({ title, student_name: student, task_category: cat, description: 'Verified activity completed under educator supervision.' })
  }).then(res => {
    showToast('Activity logged successfully', 'success');
    loadAdminActivities();
    loadAdminOverview();
  }).catch(err => showToast(err.message, 'error'));
}

async function adminDeleteActivity(actId) {
  if (!confirm(`Delete activity record ${actId}?`)) return;
  try {
    await api(`/api/admin/activities/${actId}`, { method: 'DELETE' });
    showToast('Activity deleted', 'info');
    loadAdminActivities();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 6. Founder Profiles Management (Section 5 & 6)
async function loadAdminFounders() {
  try {
    const res = await api('/api/admin/founders');
    const founders = res.founders || [];
    founders.forEach(f => {
      if (f.id === 'founder-1' || f.name.includes('Kshitij')) {
        document.getElementById('founder-1-name').value = f.name;
        document.getElementById('founder-1-designation').value = f.designation || 'Founder';
        document.getElementById('founder-1-role').value = f.role || 'Ideation & Research';
        document.getElementById('founder-1-photo').value = f.photo_url || '/assets/kshitij-pawar.jpg';
        document.getElementById('founder-1-bio').value = f.biography || '';
        const prev = document.getElementById('preview-founder-1-img');
        if (prev) prev.src = f.photo_url || '/assets/kshitij-pawar.jpg';
      } else {
        document.getElementById('founder-2-name').value = f.name;
        document.getElementById('founder-2-designation').value = f.designation || 'Co-founder';
        document.getElementById('founder-2-role').value = f.role || 'Development & Technology';
        document.getElementById('founder-2-photo').value = f.photo_url || '/assets/yash-arjunwar.jpg';
        document.getElementById('founder-2-bio').value = f.biography || '';
        const prev = document.getElementById('preview-founder-2-img');
        if (prev) prev.src = f.photo_url || '/assets/yash-arjunwar.jpg';
      }
    });
  } catch (err) {
    console.error('loadAdminFounders error:', err);
  }
}

async function handleAdminFounderSave(e, founderId) {
  e.preventDefault();
  const prefix = founderId === 'founder-1' ? 'founder-1' : 'founder-2';
  const name = document.getElementById(`${prefix}-name`).value.trim();
  const designation = document.getElementById(`${prefix}-designation`).value.trim();
  const role = document.getElementById(`${prefix}-role`).value.trim();
  const photo_url = document.getElementById(`${prefix}-photo`).value.trim();
  const biography = document.getElementById(`${prefix}-bio`).value.trim();

  try {
    const res = await api(`/api/admin/founders/${founderId}`, {
      method: 'PUT',
      body: JSON.stringify({ name, designation, role, photo_url, biography })
    });
    showToast(res.message || 'Founder profile updated successfully', 'success');
    loadAdminFounders();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 7. Dedicated Gallery CMS (Section 4)
async function loadAdminGallery() {
  try {
    const res = await api('/api/admin/gallery');
    const items = res.gallery || [];
    const tbody = document.getElementById('admin-gallery-tbody');
    if (!tbody) return;

    if (items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">No photographs uploaded yet. Click "Upload / Add Photograph" to add.</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map(g => `
      <tr>
        <td>
          <img src="${g.image_url}" alt="${g.title}" style="width:60px; height:45px; object-fit:cover; border-radius:4px;" onclick="openLightbox('${g.image_url}', '${g.title.replace(/'/g, "\\'")}', '${g.category}', '${(g.description || '').replace(/'/g, "\\'")}')" />
        </td>
        <td><strong>${g.title}</strong></td>
        <td><span class="status-pill accepted">${g.category || 'Initiatives'}</span></td>
        <td><small style="color:var(--text-muted);">${g.description || '—'}</small></td>
        <td>
          <button class="${g.published !== false ? 'status-pill verified' : 'status-pill submitted'}" style="cursor:pointer;" onclick="adminToggleGalleryPublish('${g.id}', ${g.published !== false})">
            ${g.published !== false ? '✅ Published' : 'Draft'}
          </button>
        </td>
        <td>
          <button class="btn-danger" style="padding:3px 8px; font-size:0.75rem;" onclick="adminDeleteGallery('${g.id}')">🗑️</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast('Failed to load gallery: ' + err.message, 'error');
  }
}

function openAdminAddGalleryModal() {
  document.getElementById('admin-gallery-id').value = '';
  document.getElementById('admin-gallery-title').value = '';
  document.getElementById('admin-gallery-category').value = 'Initiatives';
  document.getElementById('admin-gallery-url').value = '';
  document.getElementById('admin-gallery-desc').value = '';
  document.getElementById('admin-gallery-published').checked = true;
  document.getElementById('modal-admin-gallery').classList.add('active');
}

function closeAdminGalleryModal() {
  document.getElementById('modal-admin-gallery').classList.remove('active');
}

async function handleAdminGallerySubmit(e) {
  e.preventDefault();
  const title = document.getElementById('admin-gallery-title').value.trim();
  const category = document.getElementById('admin-gallery-category').value;
  const image_url = document.getElementById('admin-gallery-url').value.trim();
  const description = document.getElementById('admin-gallery-desc').value.trim();
  const published = document.getElementById('admin-gallery-published').checked;

  try {
    const res = await api('/api/admin/gallery', {
      method: 'POST',
      body: JSON.stringify({ title, category, image_url, description, published })
    });
    showToast(res.message || 'Photograph added to gallery', 'success');
    closeAdminGalleryModal();
    loadAdminGallery();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminToggleGalleryPublish(id, currentPub) {
  try {
    await api(`/api/admin/gallery/${id}`, {
      method: 'PUT',
      body: JSON.stringify({ published: !currentPub })
    });
    showToast(`Photograph ${!currentPub ? 'published' : 'unpublished'}`, 'success');
    loadAdminGallery();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminDeleteGallery(id) {
  if (!confirm('Delete photograph from gallery?')) return;
  try {
    await api(`/api/admin/gallery/${id}`, { method: 'DELETE' });
    showToast('Photograph removed', 'info');
    loadAdminGallery();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 8. Milestones (Project History)
async function loadAdminMilestones() {
  try {
    const res = await api('/api/admin/milestones');
    const items = res.milestones || [];
    const tbody = document.getElementById('admin-milestones-tbody');
    if (!tbody) return;

    if (items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:24px;">No milestones created yet. Click "Add Milestone" to begin building timeline.</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map(m => `
      <tr>
        <td><strong>${m.date}</strong></td>
        <td><strong>${m.title}</strong></td>
        <td><small style="color:var(--text-muted);">${m.description}</small></td>
        <td><span class="status-pill ${m.published !== false ? 'verified' : 'submitted'}">${m.published !== false ? 'Published' : 'Draft'}</span></td>
        <td>
          <button class="btn-danger" style="padding:3px 8px; font-size:0.75rem;" onclick="adminDeleteMilestone('${m.id}')">🗑️</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAdminAddMilestoneModal() {
  document.getElementById('admin-milestone-title').value = '';
  document.getElementById('admin-milestone-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('admin-milestone-desc').value = '';
  document.getElementById('admin-milestone-photo').value = '';
  document.getElementById('admin-milestone-published').checked = true;
  document.getElementById('modal-admin-milestone').classList.add('active');
}

function closeAdminMilestoneModal() {
  document.getElementById('modal-admin-milestone').classList.remove('active');
}

async function handleAdminMilestoneSubmit(e) {
  e.preventDefault();
  const title = document.getElementById('admin-milestone-title').value.trim();
  const date = document.getElementById('admin-milestone-date').value;
  const description = document.getElementById('admin-milestone-desc').value.trim();
  const photo_url = document.getElementById('admin-milestone-photo').value.trim();
  const published = document.getElementById('admin-milestone-published').checked;

  try {
    await api('/api/admin/milestones', {
      method: 'POST',
      body: JSON.stringify({ title, date, description, photo_url, published })
    });
    showToast('Milestone added', 'success');
    closeAdminMilestoneModal();
    loadAdminMilestones();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminDeleteMilestone(id) {
  if (!confirm('Delete milestone?')) return;
  try {
    await api(`/api/admin/milestones/${id}`, { method: 'DELETE' });
    showToast('Milestone deleted', 'info');
    loadAdminMilestones();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 9. Achievements & Certifications
async function loadAdminAchievements() {
  try {
    const res = await api('/api/admin/achievements');
    const items = res.achievements || [];
    const tbody = document.getElementById('admin-achievements-tbody');
    if (!tbody) return;

    if (items.length === 0) {
      tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; color:var(--text-muted); padding:24px;">No achievements uploaded yet.</td></tr>`;
      return;
    }

    tbody.innerHTML = items.map(a => `
      <tr>
        <td><strong>${a.title}</strong></td>
        <td><span class="status-pill accepted">${a.issuing_org}</span></td>
        <td><small>${a.date}</small></td>
        <td><small>${a.category || 'General'}</small></td>
        <td><span class="status-pill ${a.published !== false ? 'verified' : 'submitted'}">${a.published !== false ? 'Published' : 'Draft'}</span></td>
        <td>
          <button class="btn-danger" style="padding:3px 8px; font-size:0.75rem;" onclick="adminDeleteAchievement('${a.id}')">🗑️</button>
        </td>
      </tr>
    `).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function openAdminAddAchievementModal() {
  document.getElementById('admin-achievement-title').value = '';
  document.getElementById('admin-achievement-issuer').value = '';
  document.getElementById('admin-achievement-date').value = new Date().toISOString().split('T')[0];
  document.getElementById('admin-achievement-desc').value = '';
  document.getElementById('admin-achievement-url').value = '';
  document.getElementById('admin-achievement-published').checked = true;
  document.getElementById('modal-admin-achievement').classList.add('active');
}

function closeAdminAchievementModal() {
  document.getElementById('modal-admin-achievement').classList.remove('active');
}

async function handleAdminAchievementSubmit(e) {
  e.preventDefault();
  const title = document.getElementById('admin-achievement-title').value.trim();
  const issuing_org = document.getElementById('admin-achievement-issuer').value.trim();
  const date = document.getElementById('admin-achievement-date').value;
  const description = document.getElementById('admin-achievement-desc').value.trim();
  const certificate_url = document.getElementById('admin-achievement-url').value.trim();
  const category = document.getElementById('admin-achievement-category').value.trim();
  const published = document.getElementById('admin-achievement-published').checked;

  try {
    await api('/api/admin/achievements', {
      method: 'POST',
      body: JSON.stringify({ title, issuing_org, date, description, certificate_url, category, published })
    });
    showToast('Achievement recorded', 'success');
    closeAdminAchievementModal();
    loadAdminAchievements();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

async function adminDeleteAchievement(id) {
  if (!confirm('Delete achievement record?')) return;
  try {
    await api(`/api/admin/achievements/${id}`, { method: 'DELETE' });
    showToast('Achievement deleted', 'info');
    loadAdminAchievements();
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 10. Website Content Management (CMS)
async function loadAdminSiteContent() {
  try {
    const res = await api('/api/admin/site-content');
    const c = res.content || {};

    const elHeroTitle = document.getElementById('cms-hero-title');
    if (elHeroTitle) elHeroTitle.value = c.project_name ? `${c.project_name} — ${c.tagline}` : 'Project Prithvi';

    const elHeroSub = document.getElementById('cms-hero-subtitle');
    if (elHeroSub) elHeroSub.value = c.supporting_statement || '';

    const elAbout = document.getElementById('cms-about-us');
    if (elAbout) elAbout.value = c.about_us || '';

    const elMission = document.getElementById('cms-mission');
    if (elMission) elMission.value = c.mission || '';

    const elVision = document.getElementById('cms-vision');
    if (elVision) elVision.value = c.vision || '';

    const elEmail = document.getElementById('cms-contact-email');
    if (elEmail) elEmail.value = c.contact_email || '';

    const elPhone = document.getElementById('cms-contact-phone');
    if (elPhone) elPhone.value = c.contact_phone || '';

    const elAddress = document.getElementById('cms-contact-address');
    if (elAddress) elAddress.value = c.contact_address || '';
  } catch (err) {
    console.error('loadAdminSiteContent error:', err);
  }
}

async function handleAdminSiteContentSave(e) {
  e.preventDefault();
  const about_us = document.getElementById('cms-about-us').value.trim();
  const mission = document.getElementById('cms-mission').value.trim();
  const vision = document.getElementById('cms-vision').value.trim();
  const contact_email = document.getElementById('cms-contact-email').value.trim();
  const contact_phone = document.getElementById('cms-contact-phone').value.trim();
  const contact_address = document.getElementById('cms-contact-address').value.trim();

  try {
    const res = await api('/api/admin/site-content', {
      method: 'PUT',
      body: JSON.stringify({ about_us, mission, vision, contact_email, contact_phone, contact_address })
    });
    showToast(res.message || 'Website content saved successfully', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// 11. Settings & Audit
async function loadAdminSettings() {
  try {
    const res = await api('/api/admin/settings');
    const settings = res.settings || {};
    const rates = settings.reward_rates || {};
    const xp = settings.xp_rates || {};

    const elNonAgri = document.getElementById('setting-rate-non-agri');
    if (elNonAgri) elNonAgri.value = rates['cat-non-agri'] || 10;
    const elAgri = document.getElementById('setting-rate-agri');
    if (elAgri) elAgri.value = rates['cat-agri'] || 8;
    const elEwaste = document.getElementById('setting-rate-ewaste');
    if (elEwaste) elEwaste.value = rates['cat-ewaste'] || 50;
    const elReg = document.getElementById('setting-xp-reg');
    if (elReg) elReg.value = xp.registration || 20;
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
    showToast(res.message || 'Conversion settings saved', 'success');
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

    if (logs.length === 0) {
      tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; color:var(--text-muted); padding:24px;">No audit records found.</td></tr>`;
      return;
    }

    tbody.innerHTML = logs.map(l => `
      <tr>
        <td><small>${new Date(l.created_at || l.timestamp).toLocaleString()}</small></td>
        <td><strong>${l.actor_name}</strong></td>
        <td><span class="status-pill scheduled">${l.action}</span></td>
        <td>${l.details}</td>
        <td><small>${l.ip || '127.0.0.1'}</small></td>
      </tr>
    `).join('');
  } catch (err) {
    console.error('Failed to load audit logs', err);
  }
}

function openBroadcastModal() {
  const modal = document.getElementById('modal-admin-broadcast');
  if (modal) {
    document.getElementById('admin-broadcast-title').value = 'Official Platform Announcement';
    document.getElementById('admin-broadcast-message').value = '';
    document.getElementById('admin-broadcast-role').value = 'all';
    modal.classList.add('active');
    setTimeout(() => {
      const msgInput = document.getElementById('admin-broadcast-message');
      if (msgInput) msgInput.focus();
    }, 100);
  } else {
    const msg = prompt('Enter official announcement message for all platform stakeholders:');
    if (!msg || !msg.trim()) return;
    submitBroadcastAnnouncement('Official Platform Announcement', msg.trim(), 'all');
  }
}

function closeAdminBroadcastModal() {
  const modal = document.getElementById('modal-admin-broadcast');
  if (modal) modal.classList.remove('active');
}

async function handleAdminBroadcastSubmit(e) {
  if (e) e.preventDefault();
  const title = (document.getElementById('admin-broadcast-title')?.value || 'Official Platform Announcement').trim();
  const message = (document.getElementById('admin-broadcast-message')?.value || '').trim();
  const target_role = document.getElementById('admin-broadcast-role')?.value || 'all';

  if (!message) {
    showToast('Please enter an announcement message.', 'error');
    return;
  }

  const submitBtn = document.getElementById('btn-submit-broadcast');
  if (submitBtn) {
    submitBtn.disabled = true;
    submitBtn.textContent = 'Delivering...';
  }

  await submitBroadcastAnnouncement(title, message, target_role);

  if (submitBtn) {
    submitBtn.disabled = false;
    submitBtn.textContent = '📢 Deliver Announcement';
  }
}

async function submitBroadcastAnnouncement(title, message, target_role = 'all') {
  try {
    const res = await api('/api/admin/broadcast', {
      method: 'POST',
      body: JSON.stringify({ title, message, target_role })
    });
    showToast(res.message || 'Broadcast announcement delivered successfully!', 'success');
    closeAdminBroadcastModal();
    if (typeof loadNotifications === 'function') loadNotifications();
    if (typeof loadAdminDashboardData === 'function') loadAdminDashboardData();
  } catch (err) {
    showToast(err.message || 'Failed to deliver announcement', 'error');
  }
}

// ============================================================================
// PUBLIC PORTFOLIO, GALLERY & LIGHTBOX HELPERS
// ============================================================================

async function loadPublicContent() {
  try {
    // 1. Content
    const contentRes = await api('/api/public/site-content');
    const c = contentRes.content || {};
    if (c.about_us) {
      const elAbout = document.getElementById('pub-about-text');
      if (elAbout) elAbout.textContent = c.about_us;
    }
    if (c.mission) {
      const elMission = document.getElementById('pub-mission-text');
      if (elMission) elMission.textContent = c.mission;
    }
    if (c.vision) {
      const elVision = document.getElementById('pub-vision-text');
      if (elVision) elVision.textContent = c.vision;
    }

    // 2. Stats
    const statsRes = await api('/api/public/stats');
    const s = statsRes.stats || {};
    const elWaste = document.getElementById('pub-stat-waste');
    if (elWaste) elWaste.textContent = `${(s.total_waste_kg || 0).toFixed(1)} kg`;
    const elReqs = document.getElementById('pub-stat-requests');
    if (elReqs) elReqs.textContent = s.verified_submissions_count || 0;
    const elCit = document.getElementById('pub-stat-citizens');
    if (elCit) elCit.textContent = s.total_citizens_registered || 0;
    const elStu = document.getElementById('pub-stat-students');
    if (elStu) elStu.textContent = s.total_students_participating || 0;
    const elPart = document.getElementById('pub-stat-partners');
    if (elPart) elPart.textContent = s.authorized_partners_count || 0;

    // 3. Milestones (Timeline)
    const mileRes = await api('/api/public/milestones');
    const milestones = mileRes.milestones || [];
    const timelineEl = document.getElementById('pub-timeline-container');
    if (timelineEl) {
      if (milestones.length === 0) {
        timelineEl.innerHTML = `
          <div class="empty-state-box">
            <div class="empty-state-icon">📜</div>
            <div class="empty-state-title">Milestones in Progress</div>
            <div class="empty-state-desc">Project milestones and historical field breakthroughs are being recorded and verified by administration.</div>
          </div>
        `;
      } else {
        timelineEl.innerHTML = milestones.map(m => `
          <div class="timeline-milestone">
            <div class="timeline-dot"></div>
            <div class="timeline-card">
              <div class="timeline-date">${m.date}</div>
              <h4 class="timeline-title">${m.title}</h4>
              <p class="timeline-desc">${m.description}</p>
              ${m.photo_url ? `<img src="${m.photo_url}" style="max-height:160px; border-radius:6px; margin-top:8px; object-fit:cover;" />` : ''}
            </div>
          </div>
        `).join('');
      }
    }

    // 4. Achievements
    const achRes = await api('/api/public/achievements');
    const achievements = achRes.achievements || [];
    const achEl = document.getElementById('pub-achievements-container');
    if (achEl) {
      if (achievements.length === 0) {
        achEl.innerHTML = `
          <div class="empty-state-box" style="grid-column: 1 / -1;">
            <div class="empty-state-icon">🏆</div>
            <div class="empty-state-title">Achievements &amp; Recognitions</div>
            <div class="empty-state-desc">Official certificates and award recognitions will be published here upon verification.</div>
          </div>
        `;
      } else {
        achEl.innerHTML = achievements.map(a => `
          <div class="achievement-card">
            <div class="achievement-icon">🎖️</div>
            <h4 class="achievement-title">${a.title}</h4>
            <div class="achievement-issuer">${a.issuing_org}</div>
            <p class="achievement-desc">${a.description || ''}</p>
            <div class="achievement-date">Date: ${a.date} &bull; ${a.category || 'Environmental'}</div>
            ${a.certificate_url ? `<button class="btn-secondary" style="margin-top:10px; font-size:0.78rem;" onclick="openLightbox('${a.certificate_url}', '${a.title.replace(/'/g, "\\'")}', '${a.issuing_org}', '${(a.description || '').replace(/'/g, "\\'")}')">🔍 View Certificate Document</button>` : ''}
          </div>
        `).join('');
      }
    }

    // 5. Gallery Preview (up to 3 items)
    const galRes = await api('/api/public/gallery');
    const galItems = (galRes.gallery || []).slice(0, 3);
    const galPrevEl = document.getElementById('pub-gallery-preview-container');
    if (galPrevEl) {
      if (galItems.length === 0) {
        galPrevEl.innerHTML = `
          <div class="empty-state-box" style="grid-column: 1 / -1;">
            <div class="empty-state-icon">📷</div>
            <div class="empty-state-title">Visual Gallery Coming Soon</div>
            <div class="empty-state-desc">Official photographs of Project Prithvi drives, community collections, and school initiatives will be showcased here.</div>
          </div>
        `;
      } else {
        galPrevEl.innerHTML = galItems.map(g => `
          <div class="gallery-card-item" onclick="openLightbox('${g.image_url}', '${g.title.replace(/'/g, "\\'")}', '${g.category}', '${(g.description || '').replace(/'/g, "\\'")}')">
            <div class="gallery-thumb-wrap">
              <img src="${g.image_url}" alt="${g.title}" class="gallery-thumb-img" />
              <div class="gallery-cat-tag">${g.category || 'Initiative'}</div>
            </div>
            <div class="gallery-info">
              <div class="gallery-item-title">${g.title}</div>
              <div class="gallery-item-desc">${g.description || ''}</div>
            </div>
          </div>
        `).join('');
      }
    }
  } catch (err) {
    console.error('loadPublicContent error:', err);
  }
}

// Full Gallery View Page
async function loadFullGallery(category = 'all') {
  try {
    let url = '/api/public/gallery';
    if (category && category !== 'all') {
      url += `?category=${encodeURIComponent(category)}`;
    }
    const res = await api(url);
    const items = res.gallery || [];
    const container = document.getElementById('full-gallery-grid-container');
    if (!container) return;

    if (items.length === 0) {
      container.innerHTML = `
        <div class="empty-state-box" style="grid-column: 1 / -1;">
          <div class="empty-state-icon">📷</div>
          <div class="empty-state-title">No Photographs in this Category</div>
          <div class="empty-state-desc">Photographs in this category will appear once published by project administrators.</div>
        </div>
      `;
      return;
    }

    container.innerHTML = items.map(g => `
      <div class="gallery-card-item" onclick="openLightbox('${g.image_url}', '${g.title.replace(/'/g, "\\'")}', '${g.category}', '${(g.description || '').replace(/'/g, "\\'")}')">
        <div class="gallery-thumb-wrap">
          <img src="${g.image_url}" alt="${g.title}" class="gallery-thumb-img" />
          <div class="gallery-cat-tag">${g.category || 'Initiative'}</div>
        </div>
        <div class="gallery-info">
          <div class="gallery-item-title">${g.title}</div>
          <div class="gallery-item-desc">${g.description || ''}</div>
        </div>
      </div>
    `).join('');
  } catch (err) {
    showToast(err.message, 'error');
  }
}

function filterGalleryCategory(category, btnEl) {
  document.querySelectorAll('.gallery-filter-pill').forEach(b => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
  loadFullGallery(category);
}

// Lightbox Modal
function openLightbox(imgUrl, title, category, desc) {
  const modal = document.getElementById('modal-lightbox');
  if (!modal) return;
  document.getElementById('lightbox-img').src = imgUrl;
  document.getElementById('lightbox-title').textContent = title || 'Project Prithvi Photograph';
  document.getElementById('lightbox-cat-badge').textContent = category || 'General';
  document.getElementById('lightbox-desc').textContent = desc || '';
  modal.classList.add('active');
}

function closeLightbox() {
  const modal = document.getElementById('modal-lightbox');
  if (modal) modal.classList.remove('active');
}

// Mandatory Password Change Handling
function openForcePasswordChangeModal() {
  const modal = document.getElementById('modal-force-password-change');
  if (modal) modal.classList.add('active');
}

async function handleForcePasswordChange(e) {
  e.preventDefault();
  const current_password = document.getElementById('force-current-password').value;
  const new_password = document.getElementById('force-new-password').value;
  const confirm_password = document.getElementById('force-confirm-password').value;

  if (new_password !== confirm_password) {
    return showToast('New password and confirmation do not match.', 'error');
  }
  if (new_password.length < 8) {
    return showToast('New password must be at least 8 characters long.', 'error');
  }

  try {
    const res = await api('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password, new_password, confirm_password })
    });

    showToast(res.message || 'Password changed successfully!', 'success');
    document.getElementById('modal-force-password-change').classList.remove('active');

    if (STATE.user) {
      STATE.user.must_change_password = false;
    }

    switchTab(getRoleHomeTab(STATE.user?.role));
  } catch (err) {
    showToast(err.message, 'error');
  }
}

// Persistent File Upload Handler
async function handleFileUpload(event, targetInputId, section = 'general') {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  const formData = new FormData();
  formData.append('file', file);
  formData.append('section', section);

  try {
    showToast('Uploading file...', 'info');
    const res = await fetch(`/api/admin/upload?section=${encodeURIComponent(section)}`, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${STATE.token}`
      },
      body: formData
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'File upload failed');

    const targetInput = document.getElementById(targetInputId);
    if (targetInput) targetInput.value = data.file_url;
    showToast('File uploaded successfully!', 'success');
  } catch (err) {
    showToast('Upload error: ' + err.message, 'error');
  }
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
        <div style="padding:12px; background:var(--bg-surface-elevated); border-left:4px solid var(--primary-500); border-radius:var(--radius-sm); margin-bottom:8px; display:flex; justify-content:space-between; align-items:flex-start; gap:12px;">
          <div style="flex:1;">
            <div style="font-weight:700; font-size:0.9rem;">${n.title}</div>
            <div style="font-size:0.82rem; color:var(--text-muted); margin-top:2px;">${n.message || n.body || ''}</div>
            <div style="font-size:0.7rem; color:var(--text-dim); margin-top:4px;">${n.created_at ? new Date(n.created_at).toLocaleDateString() : (n.date || 'Recent')}</div>
          </div>
          ${STATE.user && STATE.user.role === 'admin' && n.id ? `
            <button class="btn-secondary" style="color:#ef4444; border-color:#fca5a5; font-size:0.75rem; padding:4px 8px; white-space:nowrap;" onclick="adminDeleteAnnouncement('${n.id}', '${(n.title||'').replace(/'/g, "\\'")}')">
              🗑️ Delete
            </button>
          ` : ''}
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
