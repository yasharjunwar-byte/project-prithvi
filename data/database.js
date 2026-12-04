/**
 * database.js - Project Prithvi Production Data Layer
 * File-based persistent JSON store with atomic writes, migration safeguards, and Super Admin provisioning.
 */
const fs = require('fs');
const path = require('path');
const { AsyncLocalStorage } = require('node:async_hooks');
const { randomUUID } = require('crypto');
const uuidv4 = () => randomUUID();
const bcrypt = require('bcryptjs');
const { applyDec2026Seed, applyDec2026PosterAndFounders } = require('./seed_dec2026');

const DEFAULT_DATA_DIR = path.join(__dirname, '..', 'data');
const DEFAULT_DB_FILE = path.join(DEFAULT_DATA_DIR, 'prithvi_db.json');
const DATA_DIR = process.env.PRITHVI_DATA_DIR ? path.resolve(process.env.PRITHVI_DATA_DIR) : DEFAULT_DATA_DIR;
const DB_FILE = path.join(DATA_DIR, 'prithvi_db.json');
const TEMP_FILE = path.join(DATA_DIR, 'prithvi_db.json.tmp');

let db = null;
const requestState = new AsyncLocalStorage();
let pgPool = null;
let pgWriteQueue = Promise.resolve();
let pgDirty = false;
let lastSaveError = null;

function currentData() {
  return requestState.getStore()?.snapshot ?? db;
}

function saveDb() {
  const state = requestState.getStore();
  if (state) {
    state.dirty = true;
    return;
  }
  if (!db) return;
  lastSaveError = null;
  const data = JSON.stringify(db, null, 2);
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(TEMP_FILE, data, 'utf8');
    try {
      fs.renameSync(TEMP_FILE, DB_FILE);
    } catch (renameErr) {
      // Fallback for Windows EPERM/EBUSY transient file locks
      fs.writeFileSync(DB_FILE, data, 'utf8');
      try { if (fs.existsSync(TEMP_FILE)) fs.unlinkSync(TEMP_FILE); } catch (_) {}
    }
  } catch (err) {
    lastSaveError = err;
    console.error('Failed to save database:', err);
    if (!pgPool) {
      throw new Error('Failed to persist database changes to disk: ' + err.message);
    }
  }
  if (pgPool) {
    pgDirty = true;
  }
}

// Temporary passwords for initial administrator setup
const KSHITIJ_TEMP_PASS = 'Prithvi!KX29#Green7';
const YASH_TEMP_PASS = 'Prithvi!YA84#Earth6';

function runMigrations() {
  if (!db) return;
  let changed = false;

  // Ensure all core tables exist
  const requiredTables = [
    'users', 'categories', 'authorities', 'requests',
    'reward_transactions', 'xp_transactions', 'products',
    'redemptions', 'schools', 'teams', 'students',
    'evaluations', 'prizes', 'notifications', 'audit_logs',
    'settings', 'student_activities', 'parent_student_links',
    'announcements', 'gallery', 'milestones', 'achievements'
  ];

  requiredTables.forEach(table => {
    if (!db[table]) {
      db[table] = [];
      changed = true;
    }
  });

  if (!db.site_content) {
    db.site_content = {
      project_name: 'PROJECT PRITHVI',
      tagline: 'Innovating for a Greener Tomorrow.',
      institution: 'PM SHRI Kendriya Vidyalaya Balaghat',
      supporting_statement: 'Driven by ideas. Built through innovation. Inspired by our planet.',
      hero_title: 'Unified Pollution Control & Smart Waste Management',
      hero_subtitle: 'Connecting Students, Parents, School Teachers, Municipal Corporations & Gaushalas, and Citizens into one high-impact digital sustainability ecosystem.',
      footer_text: '© 2026 Project Prithvi. All Rights Reserved. Co-founded by Kshitij Pawar & Yash Arjunwar.',
      about_us: 'Project Prithvi is a student-led environmental initiative focused on addressing environmental challenges through technology, awareness and collective action. Initiated at PM SHRI Kendriya Vidyalaya Balaghat, the platform bridges digital waste collection with school-based pollution control initiatives to create measurable ecological restoration.',
      mission: 'To combat environmental pollution through community-driven smart waste management and student-led environmental initiatives, creating a sustainable and zero-waste tomorrow.',
      vision: 'A unified digital ecosystem uniting citizens, students, schools, municipal authorities, and recyclers to achieve measurable environmental restoration and circular waste practices.',
      contact_email: 'contact@projectprithvi.org',
      contact_phone: '+91 93404 88939',
      contact_address: 'PM SHRI Kendriya Vidyalaya, Balaghat, Madhya Pradesh, India',
      social_links: {
        github: 'https://github.com/yasharjunwar-byte/project-prithvi',
        twitter: '',
        linkedin: '',
        instagram: ''
      },
      faqs: []
    };
    changed = true;
  } else {
    if (!db.site_content.hero_title) {
      db.site_content.hero_title = 'Unified Pollution Control & Smart Waste Management';
      changed = true;
    }
    if (!db.site_content.hero_subtitle) {
      db.site_content.hero_subtitle = 'Connecting Students, Parents, School Teachers, Municipal Corporations & Gaushalas, and Citizens into one high-impact digital sustainability ecosystem.';
      changed = true;
    }
    if (!db.site_content.footer_text) {
      db.site_content.footer_text = '© 2026 Project Prithvi. All Rights Reserved. Co-founded by Kshitij Pawar & Yash Arjunwar.';
      changed = true;
    }
  }

  // Ensure Founder Profiles exist
  if (!db.founder_profiles || db.founder_profiles.length === 0) {
    db.founder_profiles = [
      {
        id: 'founder-1',
        name: 'Kshitij Pawar',
        designation: 'Founder',
        role: 'Ideation & Research',
        biography: 'Kshitij Pawar initiated Project Prithvi and developed its foundational idea through environmental research, conceptual planning and identification of environmental challenges.',
        photo_url: '/assets/kshitij-pawar.jpg',
        institution: 'PM SHRI Kendriya Vidyalaya Balaghat',
        order: 1
      },
      {
        id: 'founder-2',
        name: 'Yash Arjunwar',
        designation: 'Co-founder',
        role: 'Development & Technology',
        biography: 'Yash Arjunwar led the technical development of Project Prithvi, contributing to its coding, website development and digital dashboard implementation.',
        photo_url: '/assets/yash-arjunwar.jpg',
        institution: 'PM SHRI Kendriya Vidyalaya Balaghat',
        order: 2
      }
    ];
    changed = true;
  }

  // Ensure genuine Waste Categories exist
  if (!db.categories || db.categories.length === 0) {
    db.categories = [
      {
        id: 'cat-non-agri',
        name: 'Non-Agricultural Waste',
        slug: 'non-agri',
        description: 'Household waste, plastic packaging, paper & cardboard, scrap metals, glass bottles, and municipal dry recyclables.',
        target_authority: 'Municipal Corporation & Certified Dry Waste Recyclers',
        points_per_kg: 10,
        active: true
      },
      {
        id: 'cat-agri',
        name: 'Agricultural Waste',
        slug: 'agri',
        description: 'Crop residues (stubble/parali), agricultural plant waste, organic farm residues, bagasse, and agro-processing by-products.',
        target_authority: 'Registered Gaushalas, Bio-Composting Units & Agricultural Aggregators',
        points_per_kg: 8,
        active: true
      },
      {
        id: 'cat-ewaste',
        name: 'E-Waste',
        slug: 'e-waste',
        description: 'Old smartphones, discarded computers/laptops, electronic accessories, chargers, circuit boards, batteries, and appliances.',
        target_authority: 'Authorised CPCB/State PCB Certified E-Waste Recyclers',
        points_per_kg: 50,
        active: true
      },
      {
        id: 'cat-other',
        name: 'Other Waste',
        slug: 'other',
        description: 'Construction debris, textile/clothing scraps, bulky household goods, garden clippings, and miscellaneous recyclable items.',
        target_authority: 'Municipal Special Collection Unit & Authorised Waste Partners',
        points_per_kg: 6,
        active: true
      }
    ];
    changed = true;
  } else if (!db.categories.find(c => c.id === 'cat-other')) {
    db.categories.push({
      id: 'cat-other',
      name: 'Other Waste',
      slug: 'other',
      description: 'Construction debris, textile/clothing scraps, bulky household goods, garden clippings, and miscellaneous recyclable items.',
      target_authority: 'Municipal Special Collection Unit & Authorised Waste Partners',
      points_per_kg: 6,
      active: true
    });
    changed = true;
  }

  // Ensure structural Vidyalaya school & 4 challenge teams exist (no demo student records)
  if (!db.schools || db.schools.length === 0) {
    db.schools = [
      {
        id: 'sch-001',
        name: 'PM SHRI Kendriya Vidyalaya Balaghat',
        city: 'Balaghat',
        state: 'Madhya Pradesh',
        status: 'active'
      }
    ];
    changed = true;
  }

  if (!db.teams || db.teams.length === 0) {
    db.teams = [
      { id: 'team-a', school_id: 'sch-001', team_key: 'A', name: 'Team A – Green Guardians', leader_name: 'To be assigned', members_count: 0, theme_color: '#10b981' },
      { id: 'team-b', school_id: 'sch-001', team_key: 'B', name: 'Team B – Dust Busters', leader_name: 'To be assigned', members_count: 0, theme_color: '#f59e0b' },
      { id: 'team-c', school_id: 'sch-001', team_key: 'C', name: 'Team C – Waste Management', leader_name: 'To be assigned', members_count: 0, theme_color: '#3b82f6' },
      { id: 'team-d', school_id: 'sch-001', team_key: 'D', name: 'Team D – Smoke Prevention', leader_name: 'To be assigned', members_count: 0, theme_color: '#ef4444' }
    ];
    changed = true;
  }

  // Filter out any legacy demonstration accounts
  const demoEmailPrefixes = ['student@', 'parent@', 'school@', 'authority@', 'gaushala@', 'citizen@', 'pendingorg@', 'kshitijtemporary32@', 'admin@prithvi.org'];
  const initialUserCount = db.users.length;
  db.users = db.users.filter(u => {
    if (!u.email) return false;
    const lower = u.email.toLowerCase();
    const isDemo = demoEmailPrefixes.some(p => lower.startsWith(p)) || lower.includes('@test.org') || lower.includes('@ecowaste.in') || lower.includes('@kvsimrol.edu.in');
    return !isDemo;
  });
  if (db.users.length !== initialUserCount) {
    changed = true;
  }

  // 1. Ensure Super Administrator 1: Kshitij Pawar (kshitij6109@gmail.com)
  let kshitijUser = db.users.find(u => u.email.toLowerCase() === 'kshitij6109@gmail.com');
  if (!kshitijUser) {
    const kshitijHash = bcrypt.hashSync(KSHITIJ_TEMP_PASS, 10);
    kshitijUser = {
      id: 'usr-admin-kshitij',
      full_name: 'Kshitij Pawar',
      email: 'kshitij6109@gmail.com',
      mobile: '9340488939',
      password_hash: kshitijHash,
      address: 'PM SHRI Kendriya Vidyalaya Campus',
      city: 'Balaghat',
      pincode: '481001',
      role: 'admin',
      super_admin: true,
      status: 'active',
      reward_points: 0,
      xp: 0,
      verified: true,
      must_change_password: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.users.push(kshitijUser);
    changed = true;
  } else {
    // Keep admin privileges intact
    if (kshitijUser.role !== 'admin' || !kshitijUser.super_admin) {
      kshitijUser.role = 'admin';
      kshitijUser.super_admin = true;
      changed = true;
    }
  }

  // 2. Ensure Super Administrator 2: Yash Arjunwar (arjunwaryash@gmail.com)
  let yashUser = db.users.find(u => u.email.toLowerCase() === 'arjunwaryash@gmail.com');
  if (!yashUser) {
    const yashHash = bcrypt.hashSync(YASH_TEMP_PASS, 10);
    yashUser = {
      id: 'usr-admin-yash',
      full_name: 'Yash Arjunwar',
      email: 'arjunwaryash@gmail.com',
      mobile: '6265038042',
      password_hash: yashHash,
      address: 'Indore',
      city: 'Indore',
      pincode: '452020',
      role: 'admin',
      super_admin: true,
      status: 'active',
      reward_points: 0,
      xp: 0,
      verified: true,
      must_change_password: true,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    db.users.push(yashUser);
    changed = true;
  } else {
    // Keep admin privileges intact
    if (yashUser.role !== 'admin' || !yashUser.super_admin) {
      yashUser.role = 'admin';
      yashUser.super_admin = true;
      changed = true;
    }
  }

  if (applyDec2026Seed(db)) {
    changed = true;
  }
  if (applyDec2026PosterAndFounders(db)) {
    changed = true;
  }

  if (changed) {
    saveDb();
    console.log('Production database migrations verified successfully.');
  }
  return changed;
}

function initDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  // If PRITHVI_DATA_DIR points to a fresh mounted disk, seed once from bundled DB without overwriting existing data
  if (!fs.existsSync(DB_FILE) && DATA_DIR !== DEFAULT_DATA_DIR && fs.existsSync(DEFAULT_DB_FILE)) {
    fs.copyFileSync(DEFAULT_DB_FILE, DB_FILE);
    console.log('Seeded initial database onto persistent data directory.');
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      db = JSON.parse(raw);
      console.log('Database loaded successfully from file.');
      runMigrations();
      return;
    } catch (e) {
      console.warn('Existing database corrupted or unreadable, re-initializing production schema...', e.message);
    }
  }

  console.log('Initializing fresh production database for Project Prithvi...');
  const kshitijHash = bcrypt.hashSync(KSHITIJ_TEMP_PASS, 10);
  const yashHash = bcrypt.hashSync(YASH_TEMP_PASS, 10);

  db = {
    users: [
      {
        id: 'usr-admin-kshitij',
        full_name: 'Kshitij Pawar',
        email: 'kshitij6109@gmail.com',
        mobile: '9340488939',
        password_hash: kshitijHash,
        address: 'PM SHRI Kendriya Vidyalaya Campus',
        city: 'Balaghat',
        pincode: '481001',
        role: 'admin',
        super_admin: true,
        status: 'active',
        reward_points: 0,
        xp: 0,
        verified: true,
        must_change_password: true,
        created_at: new Date().toISOString()
      },
      {
        id: 'usr-admin-yash',
        full_name: 'Yash Arjunwar',
        email: 'arjunwaryash@gmail.com',
        mobile: '6265038042',
        password_hash: yashHash,
        address: 'Indore',
        city: 'Indore',
        pincode: '452020',
        role: 'admin',
        super_admin: true,
        status: 'active',
        reward_points: 0,
        xp: 0,
        verified: true,
        must_change_password: true,
        created_at: new Date().toISOString()
      }
    ],
    categories: [
      {
        id: 'cat-non-agri',
        name: 'Non-Agricultural Waste',
        slug: 'non-agri',
        description: 'Household waste, plastic packaging, paper & cardboard, scrap metals, glass bottles, and municipal dry recyclables.',
        target_authority: 'Municipal Corporation & Certified Dry Waste Recyclers',
        points_per_kg: 10,
        active: true
      },
      {
        id: 'cat-agri',
        name: 'Agricultural Waste',
        slug: 'agri',
        description: 'Crop residues (stubble/parali), agricultural plant waste, organic farm residues, bagasse, and agro-processing by-products.',
        target_authority: 'Registered Gaushalas, Bio-Composting Units & Agricultural Aggregators',
        points_per_kg: 8,
        active: true
      },
      {
        id: 'cat-ewaste',
        name: 'E-Waste',
        slug: 'e-waste',
        description: 'Old smartphones, discarded computers/laptops, electronic accessories, chargers, circuit boards, batteries, and appliances.',
        target_authority: 'Authorised CPCB/State PCB Certified E-Waste Recyclers',
        points_per_kg: 50,
        active: true
      },
      {
        id: 'cat-other',
        name: 'Other Waste',
        slug: 'other',
        description: 'Construction debris, textile/clothing scraps, bulky household goods, garden clippings, and miscellaneous recyclable items.',
        target_authority: 'Municipal Special Collection Unit & Authorised Waste Partners',
        points_per_kg: 6,
        active: true
      }
    ],
    authorities: [],
    requests: [],
    reward_transactions: [],
    xp_transactions: [],
    products: [],
    redemptions: [],
    schools: [
      {
        id: 'sch-001',
        name: 'PM SHRI Kendriya Vidyalaya Balaghat',
        city: 'Balaghat',
        state: 'Madhya Pradesh',
        status: 'active'
      }
    ],
    teams: [
      { id: 'team-a', school_id: 'sch-001', team_key: 'A', name: 'Team A – Green Guardians', leader_name: 'To be assigned', members_count: 0, theme_color: '#10b981' },
      { id: 'team-b', school_id: 'sch-001', team_key: 'B', name: 'Team B – Dust Busters', leader_name: 'To be assigned', members_count: 0, theme_color: '#f59e0b' },
      { id: 'team-c', school_id: 'sch-001', team_key: 'C', name: 'Team C – Waste Management', leader_name: 'To be assigned', members_count: 0, theme_color: '#3b82f6' },
      { id: 'team-d', school_id: 'sch-001', team_key: 'D', name: 'Team D – Smoke Prevention', leader_name: 'To be assigned', members_count: 0, theme_color: '#ef4444' }
    ],
    students: [],
    evaluations: [],
    prizes: [],
    notifications: [],
    student_activities: [],
    parent_student_links: [],
    announcements: [],
    gallery: [],
    milestones: [],
    achievements: [],
    audit_logs: [
      {
        id: 'aud-init-01',
        actor_id: 'usr-admin-kshitij',
        actor_name: 'Kshitij Pawar',
        action: 'SUPER_ADMIN_INITIALIZED',
        details: 'Initial super admin provisioned with mandatory temporary password policy.',
        timestamp: new Date().toISOString()
      },
      {
        id: 'aud-init-02',
        actor_id: 'usr-admin-yash',
        actor_name: 'Yash Arjunwar',
        action: 'SUPER_ADMIN_INITIALIZED',
        details: 'Initial super admin provisioned with mandatory temporary password policy.',
        timestamp: new Date().toISOString()
      }
    ],
    settings: {
      site_name: 'Project Prithvi',
      production_mode: true,
      demo_mode: false,
      enable_notifications: true
    },
    founder_profiles: [
      {
        id: 'founder-1',
        name: 'Kshitij Pawar',
        designation: 'Founder',
        role: 'Ideation & Research',
        biography: 'Kshitij Pawar initiated Project Prithvi and developed its foundational idea through environmental research, conceptual planning and identification of environmental challenges.',
        photo_url: '/assets/kshitij-pawar.jpg',
        institution: 'PM SHRI Kendriya Vidyalaya Balaghat',
        order: 1
      },
      {
        id: 'founder-2',
        name: 'Yash Arjunwar',
        designation: 'Co-founder',
        role: 'Development & Technology',
        biography: 'Yash Arjunwar led the technical development of Project Prithvi, contributing to its coding, website development and digital dashboard implementation.',
        photo_url: '/assets/yash-arjunwar.jpg',
        institution: 'PM SHRI Kendriya Vidyalaya Balaghat',
        order: 2
      }
    ],
    site_content: {
      project_name: 'PROJECT PRITHVI',
      tagline: 'Innovating for a Greener Tomorrow.',
      institution: 'PM SHRI Kendriya Vidyalaya Balaghat',
      supporting_statement: 'Driven by ideas. Built through innovation. Inspired by our planet.',
      hero_title: 'Unified Pollution Control & Smart Waste Management',
      hero_subtitle: 'Connecting Students, Parents, School Teachers, Municipal Corporations & Gaushalas, and Citizens into one high-impact digital sustainability ecosystem.',
      footer_text: '© 2026 Project Prithvi. All Rights Reserved. Co-founded by Kshitij Pawar & Yash Arjunwar.',
      about_us: 'Project Prithvi is a student-led environmental initiative focused on addressing environmental challenges through technology, awareness and collective action. Initiated at PM SHRI Kendriya Vidyalaya Balaghat, the platform bridges digital waste collection with school-based pollution control initiatives to create measurable ecological restoration.',
      mission: 'To combat environmental pollution through community-driven smart waste management and student-led environmental initiatives, creating a sustainable and zero-waste tomorrow.',
      vision: 'A unified digital ecosystem uniting citizens, students, schools, municipal authorities, and recyclers to achieve measurable environmental restoration and circular waste practices.',
      contact_email: 'contact@projectprithvi.org',
      contact_phone: '+91 93404 88939',
      contact_address: 'PM SHRI Kendriya Vidyalaya, Balaghat, Madhya Pradesh, India',
      social_links: {
        github: 'https://github.com/yasharjunwar-byte/project-prithvi',
        twitter: '',
        linkedin: '',
        instagram: ''
      },
      faqs: []
    }
  };

  saveDb();
  console.log('Project Prithvi production database initialized successfully.');
}

// Database query and persistence API
const dbService = {
  init() {
    initDb();
  },

  async initAsync() {
    const connStr = process.env.DATABASE_URL;
    if (!connStr) {
      initDb();
      return;
    }

    const { Pool } = require('pg');
    const isLocal = /localhost|127\.0\.0\.1/.test(connStr);
    pgPool = new Pool({
      connectionString: connStr,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 5
    });

    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS prithvi_state (
        id INTEGER PRIMARY KEY,
        snapshot JSONB NOT NULL,
        updated_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);
    await pgPool.query(`
      CREATE TABLE IF NOT EXISTS prithvi_uploads (
        key TEXT PRIMARY KEY,
        content_type TEXT NOT NULL,
        data BYTEA NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      )
    `);

    const res = await pgPool.query('SELECT snapshot FROM prithvi_state WHERE id = 1');
    if (res.rows.length > 0 && res.rows[0].snapshot) {
      db = typeof res.rows[0].snapshot === 'string'
        ? JSON.parse(res.rows[0].snapshot)
        : res.rows[0].snapshot;
      const migrated = runMigrations();
      if (migrated) {
        saveDb();
        await dbService.flush();
      }
      console.log('Database loaded successfully from PostgreSQL.');
    } else {
      initDb();
      await pgPool.query(
        'INSERT INTO prithvi_state (id, snapshot) VALUES (1, $1::jsonb) ON CONFLICT (id) DO NOTHING',
        [JSON.stringify(db)]
      );
      const recheck = await pgPool.query('SELECT snapshot FROM prithvi_state WHERE id = 1');
      if (recheck.rows.length > 0 && recheck.rows[0].snapshot) {
        db = typeof recheck.rows[0].snapshot === 'string'
          ? JSON.parse(recheck.rows[0].snapshot)
          : recheck.rows[0].snapshot;
        runMigrations();
      }
      pgDirty = false;
      console.log('Database initialized and synced to PostgreSQL.');
    }
  },

  isPostgresActive() {
    return !!pgPool;
  },

  getUploadRootDir() {
    return process.env.PRITHVI_DATA_DIR
      ? path.join(DATA_DIR, 'uploads')
      : path.join(__dirname, '..', 'public', 'uploads');
  },

  async saveUpload(key, contentType, buffer) {
    if (!pgPool) return;
    await pgPool.query(
      `INSERT INTO prithvi_uploads (key, content_type, data)
       VALUES ($1, $2, $3)
       ON CONFLICT (key) DO UPDATE SET content_type = EXCLUDED.content_type, data = EXCLUDED.data`,
      [key, contentType || 'application/octet-stream', buffer]
    );
  },

  async getUpload(key) {
    if (!pgPool) return null;
    const res = await pgPool.query('SELECT content_type, data FROM prithvi_uploads WHERE key = $1', [key]);
    return res.rows[0] || null;
  },

  async deleteUpload(key) {
    if (!pgPool) return;
    await pgPool.query('DELETE FROM prithvi_uploads WHERE key = $1', [key]);
  },

  async flush() {
    if (requestState.getStore()) return;
    if (!pgPool) {
      if (lastSaveError) throw lastSaveError;
      return;
    }
    if (!pgDirty) return;
    const serialized = JSON.stringify(db);
    pgDirty = false;
    pgWriteQueue = pgWriteQueue.then(() =>
      pgPool.query(
        `INSERT INTO prithvi_state (id, snapshot, updated_at)
         VALUES (1, $1::jsonb, NOW())
         ON CONFLICT (id) DO UPDATE SET snapshot = EXCLUDED.snapshot, updated_at = NOW()`,
        [serialized]
      )
    );
    try {
      await pgWriteQueue;
    } catch (err) {
      pgDirty = true;
      throw err;
    }
  },

  withSnapshot(state, callback) {
    return requestState.run(state, callback);
  },

  getSigningKey() {
    return requestState.getStore()?.signingKey;
  },

  getAll(table) {
    const db = currentData();
    if (!db || !db[table]) return [];
    return db[table];
  },

  getById(table, id) {
    const db = currentData();
    if (!db || !db[table]) return null;
    return db[table].find(item => item.id === id) || null;
  },

  find(table, predicate) {
    const db = currentData();
    if (!db || !db[table]) return null;
    return db[table].find(predicate) || null;
  },

  filter(table, predicate) {
    const db = currentData();
    if (!db || !db[table]) return [];
    return db[table].filter(predicate);
  },

  insert(table, item) {
    const db = currentData();
    if (!db) return null;
    if (!db[table]) db[table] = [];
    if (!item.id) item.id = uuidv4();
    if (!item.created_at) item.created_at = new Date().toISOString();
    db[table].unshift(item);
    saveDb();
    return item;
  },

  update(table, id, updates) {
    const db = currentData();
    if (!db || !db[table]) return null;
    const index = db[table].findIndex(item => item.id === id);
    if (index === -1) return null;
    db[table][index] = { ...db[table][index], ...updates, updated_at: new Date().toISOString() };
    saveDb();
    return db[table][index];
  },

  delete(table, id) {
    const db = currentData();
    if (!db || !db[table]) return false;
    const initialLen = db[table].length;
    db[table] = db[table].filter(item => item.id !== id);
    if (db[table].length !== initialLen) {
      saveDb();
      return true;
    }
    return false;
  },

  deleteWhere(table, predicate) {
    const db = currentData();
    if (!db || !db[table]) return 0;
    const initialLen = db[table].length;
    db[table] = db[table].filter(item => !predicate(item));
    const removed = initialLen - db[table].length;
    if (removed > 0) {
      saveDb();
    }
    return removed;
  },

  getSiteContent() {
    const db = currentData();
    if (!db) return {};
    return db.site_content || {};
  },

  updateSiteContent(updates) {
    const db = currentData();
    if (!db) return {};
    db.site_content = { ...(db.site_content || {}), ...updates, updated_at: new Date().toISOString() };
    saveDb();
    return db.site_content;
  },

  getSettings() {
    const db = currentData();
    if (!db) return {};
    return db.settings || {};
  },

  updateSettings(updates) {
    const db = currentData();
    if (!db) return {};
    db.settings = { ...(db.settings || {}), ...updates, updated_at: new Date().toISOString() };
    saveDb();
    return db.settings;
  },

  audit(actorId, actorName, action, details, ip = '127.0.0.1') {
    const db = currentData();
    const log = {
      id: 'aud-' + uuidv4().slice(0, 8),
      actor_id: actorId || 'system',
      actor_name: actorName || 'System',
      action,
      details,
      ip,
      created_at: new Date().toISOString()
    };
    if (db) {
      if (!db.audit_logs) db.audit_logs = [];
      db.audit_logs.unshift(log);
      saveDb();
    }
    return log;
  },

  addNotification(userId, title, message, type = 'info', relatedId = null) {
    const db = currentData();
    const notif = {
      id: 'notif-' + uuidv4().slice(0, 8),
      user_id: userId,
      title,
      message,
      type,
      related_id: relatedId,
      read: false,
      created_at: new Date().toISOString()
    };
    if (db) {
      if (!db.notifications) db.notifications = [];
      db.notifications.unshift(notif);
      saveDb();
    }
    return notif;
  },

  getXpLevel(xp) {
    const val = Number(xp) || 0;
    if (val >= 300) {
      return { level: 'Eco Champion', badge: 'ECO_CHAMPION', min: 300, next: null, progress: 100, color: '#16a34a' };
    }
    if (val >= 150) {
      return { level: 'Trusted Contributor', badge: 'TRUSTED_CONTRIBUTOR', min: 150, next: 300, progress: Math.min(100, Math.round(((val - 150) / 150) * 100)), color: '#2563eb' };
    }
    if (val >= 50) {
      return { level: 'Active Contributor', badge: 'ACTIVE_CONTRIBUTOR', min: 50, next: 150, progress: Math.min(100, Math.round(((val - 50) / 100) * 100)), color: '#d97706' };
    }
    return { level: 'New Contributor', badge: 'NEW_CONTRIBUTOR', min: 0, next: 50, progress: Math.min(100, Math.round((val / 50) * 100)), color: '#64748b' };
  },

  getAssignedTask(teamKey, weekNumber) {
    const tasks = [
      'Task 1: Plantation and Watering',
      'Task 2: Dust Control',
      'Task 3: Proper Garbage Disposal',
      'Task 4: Smoke and Burning Prevention'
    ];
    const teamOffsets = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
    const baseOffset = teamOffsets[(teamKey || 'A').toUpperCase()] !== undefined ? teamOffsets[(teamKey || 'A').toUpperCase()] : 0;
    const weekIndex = ((Number(weekNumber) || 1) - 1) % 4;
    const taskIndex = (baseOffset + weekIndex) % 4;
    return tasks[taskIndex];
  }
};

module.exports = dbService;
