const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const uuidv4 = () => crypto.randomUUID();

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'prithvi_db.json');
const TEMP_FILE = path.join(DATA_DIR, 'prithvi_db.tmp');

let db = null;

function saveDb() {
  try {
    const data = JSON.stringify(db, null, 2);
    fs.writeFileSync(TEMP_FILE, data, 'utf8');
    fs.renameSync(TEMP_FILE, DB_FILE);
  } catch (err) {
    console.error('Failed to save database atomically:', err);
  }
}

function runMigrations() {
  if (!db) return;
  let changed = false;

  if (!db.student_activities) {
    db.student_activities = [];
    changed = true;
  }
  if (!db.parent_student_links) {
    db.parent_student_links = [];
    changed = true;
  }
  if (!db.announcements) {
    db.announcements = [
      {
        id: 'ann-001',
        title: 'Vidyalaya November Cleanliness Drive & Evaluation',
        message: 'All 4 student teams must complete their assigned Week 4 tasks by Friday. Teachers will review photo submissions.',
        target_role: 'school_community',
        created_at: '2026-11-20T10:00:00.000Z'
      }
    ];
    changed = true;
  }

  const salt = bcrypt.genSaltSync(10);
  const defaultPasswordHash = bcrypt.hashSync('Prithvi@2026', salt);

  // 1. Ensure Student account (Kabir Mehta)
  let studentUser = db.users.find(u => u.email === 'student@prithvi.org');
  if (!studentUser) {
    studentUser = {
      id: 'usr-student-01',
      full_name: 'Kabir Mehta',
      email: 'student@prithvi.org',
      mobile: '9826019901',
      password_hash: defaultPasswordHash,
      address: 'B-12 Teachers Colony, Simrol',
      city: 'Indore',
      pincode: '452020',
      role: 'student',
      status: 'active',
      school_id: 'sch-001',
      school_name: 'Kendriya Vidyalaya No. 1, Simrol',
      class_grade: 'Class 10',
      section: 'A',
      roll_no: '102',
      student_id_code: 'KV-2026-102',
      team_id: 'team-a',
      team_name: 'TEAM A – GREEN GUARDIANS',
      parent_contact: '9826019988',
      reward_points: 75,
      xp: 85,
      badges: ['Sapling Nurse', 'Dust Patrol Hero', 'Segregation Master'],
      verified: true,
      created_at: '2026-11-04T09:00:00.000Z'
    };
    db.users.push(studentUser);
    changed = true;
  }

  // 2. Ensure Parent account (Deepak Mehta)
  let parentUser = db.users.find(u => u.email === 'parent@prithvi.org');
  if (!parentUser) {
    parentUser = {
      id: 'usr-parent-01',
      full_name: 'Deepak Mehta',
      email: 'parent@prithvi.org',
      mobile: '9826019988',
      password_hash: defaultPasswordHash,
      address: 'B-12 Teachers Colony, Simrol',
      city: 'Indore',
      pincode: '452020',
      role: 'parent',
      status: 'active',
      child_school_name: 'Kendriya Vidyalaya No. 1, Simrol',
      child_name: 'Kabir Mehta',
      relationship: 'Father',
      reward_points: 30,
      xp: 40,
      verified: true,
      created_at: '2026-11-04T09:30:00.000Z'
    };
    db.users.push(parentUser);
    changed = true;
  }

  // 3. Ensure Parent-Student link
  const linkExists = db.parent_student_links.some(l => l.parent_id === 'usr-parent-01' && l.student_id === 'usr-student-01');
  if (!linkExists) {
    db.parent_student_links.push({
      id: 'link-001',
      parent_id: 'usr-parent-01',
      student_id: 'usr-student-01',
      student_name: 'Kabir Mehta',
      school_name: 'Kendriya Vidyalaya No. 1, Simrol',
      class_grade: 'Class 10A',
      relationship: 'Father',
      status: 'verified',
      verified_at: '2026-11-04T10:00:00.000Z'
    });
    changed = true;
  }

  // 4. Ensure Teacher profile enhancements for school@prithvi.org
  const teacherUser = db.users.find(u => u.email === 'school@prithvi.org');
  if (teacherUser) {
    teacherUser.role = 'teacher'; // Unified role
    teacherUser.school_name = 'Kendriya Vidyalaya No. 1, Simrol';
    teacherUser.school_id = 'sch-001';
    teacherUser.designation = 'Senior Environmental Science Educator';
    teacherUser.teacher_id_code = 'KV-TCH-042';
    teacherUser.approval_status = 'approved';
    changed = true;
  }

  // 5. Ensure Gaushala Organisation account
  let gaushalaUser = db.users.find(u => u.email === 'gaushala@prithvi.org');
  if (!gaushalaUser) {
    gaushalaUser = {
      id: 'usr-org-gaushala',
      full_name: 'Gopal Sharma (Trustee)',
      email: 'gaushala@prithvi.org',
      mobile: '9893044556',
      password_hash: defaultPasswordHash,
      address: 'Gram Simrol Gaushala Parisar',
      city: 'Indore',
      pincode: '452020',
      role: 'organisation',
      org_name: 'Shree Krishna Gaushala & Bio-Composting Trust',
      org_type: 'Gaushala',
      org_reg_no: 'MP-GAU-2024-8871',
      category_handled: 'agri',
      approval_status: 'approved',
      status: 'active',
      reward_points: 0,
      xp: 150,
      verified: true,
      created_at: '2026-11-06T11:00:00.000Z'
    };
    db.users.push(gaushalaUser);
    changed = true;
  }

  // Ensure Gaushala in authorities list
  const gauAuth = db.authorities.find(a => a.name.includes('Gaushala'));
  if (!gauAuth) {
    db.authorities.push({
      id: 'auth-gaushala-01',
      user_id: 'usr-org-gaushala',
      name: 'Shree Krishna Gaushala & Bio-Composting Trust',
      category_handled: 'agri',
      org_type: 'Gaushala',
      contact_person: 'Gopal Sharma (Trustee)',
      phone: '+91 98930 44556',
      email: 'gaushala@prithvi.org',
      service_areas: ['452020', '453001', '453111'],
      status: 'approved',
      created_at: '2026-11-06T11:00:00.000Z'
    });
    changed = true;
  }

  // 6. Ensure Pending Organisation (for testing admin approval)
  let pendingOrg = db.users.find(u => u.email === 'pendingorg@prithvi.org');
  if (!pendingOrg) {
    pendingOrg = {
      id: 'usr-org-pending',
      full_name: 'Alok Rathore',
      email: 'pendingorg@prithvi.org',
      mobile: '9826077889',
      password_hash: defaultPasswordHash,
      address: '14 Industrial Area, Sanwer Road',
      city: 'Indore',
      pincode: '452015',
      role: 'organisation',
      org_name: 'Malwa Bio-Clean Solutions',
      org_type: 'Waste Management Agency',
      org_reg_no: 'MP-WMA-2026-1049',
      category_handled: 'non-agri',
      approval_status: 'pending',
      status: 'pending_approval',
      reward_points: 0,
      xp: 0,
      verified: false,
      created_at: '2026-11-28T16:00:00.000Z'
    };
    db.users.push(pendingOrg);
    changed = true;
  }

  // 7. Ensure Kshitij Pawar (admin)
  let kshitijUser = db.users.find(u => u.email === 'kshitijtemporary32@gmail.com');
  if (!kshitijUser) {
    kshitijUser = {
      id: 'usr-admin-kshitij',
      full_name: 'Kshitij Pawar',
      email: 'kshitijtemporary32@gmail.com',
      mobile: '9340488939',
      password_hash: defaultPasswordHash,
      address: 'Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      role: 'admin',
      status: 'active',
      reward_points: 1000,
      xp: 500,
      verified: true,
      created_at: '2026-11-29T15:43:04.133Z'
    };
    db.users.push(kshitijUser);
    changed = true;
  } else {
    kshitijUser.role = 'admin';
    kshitijUser.password_hash = defaultPasswordHash;
    kshitijUser.status = 'active';
    kshitijUser.verified = true;
    changed = true;
  }

  // 8. Ensure Arjun Yash (admin)
  let yashUser = db.users.find(u => u.email === 'arjunwaryash@gmail.com');
  if (!yashUser) {
    yashUser = {
      id: 'usr-admin-yash',
      full_name: 'Arjun Yash',
      email: 'arjunwaryash@gmail.com',
      mobile: '6265038042',
      password_hash: defaultPasswordHash,
      address: 'Indore',
      city: 'Indore',
      pincode: '452020',
      role: 'admin',
      status: 'active',
      reward_points: 1000,
      xp: 500,
      verified: true,
      created_at: '2026-11-29T16:57:49.954Z'
    };
    db.users.push(yashUser);
    changed = true;
  } else {
    yashUser.role = 'admin';
    yashUser.password_hash = defaultPasswordHash;
    yashUser.status = 'active';
    yashUser.verified = true;
    changed = true;
  }

  // 7. Seed Student Activities if empty
  if (db.student_activities.length === 0) {
    db.student_activities = [
      {
        id: 'act-001',
        student_id: 'usr-student-01',
        student_name: 'Kabir Mehta',
        school_id: 'sch-001',
        school_name: 'Kendriya Vidyalaya No. 1, Simrol',
        team_id: 'team-a',
        team_name: 'TEAM A – GREEN GUARDIANS',
        week_number: 1,
        month_year: 'November 2026',
        task_category: 'Task 1: Plantation and Watering',
        title: 'Native Neem Tree Plantation along West Playground',
        description: 'Planted 2 indigenous neem saplings with protective bamboo guards. Watered root zones and added organic vermicompost.',
        before_photo: '/assets/sample-school-plant.jpg',
        after_photo: '/assets/sample-school-plant.jpg',
        completion_date: '2026-11-06',
        status: 'verified_by_teacher',
        teacher_feedback: 'Excellent work! Great root aeration and protective staking.',
        verified_by: 'Sunita Deshmukh',
        created_at: '2026-11-06T15:00:00.000Z'
      },
      {
        id: 'act-002',
        student_id: 'usr-student-01',
        student_name: 'Kabir Mehta',
        school_id: 'sch-001',
        school_name: 'Kendriya Vidyalaya No. 1, Simrol',
        team_id: 'team-a',
        team_name: 'TEAM A – GREEN GUARDIANS',
        week_number: 2,
        month_year: 'November 2026',
        task_category: 'Task 2: Dust Control',
        title: 'Damp Corridor Cleaning & Bare Patch Mulching',
        description: 'Mopped corridor outside Class 10A using damp microfiber. Identified 2 loose dirt patches near stairs and mulched with leaf litter.',
        before_photo: '/assets/sample-school-dust.jpg',
        after_photo: '/assets/sample-school-dust.jpg',
        completion_date: '2026-11-13',
        status: 'verified_by_teacher',
        teacher_feedback: 'Visible reduction in airborne particulate dust. Good documentation.',
        verified_by: 'Sunita Deshmukh',
        created_at: '2026-11-13T16:00:00.000Z'
      },
      {
        id: 'act-003',
        student_id: 'usr-student-01',
        student_name: 'Kabir Mehta',
        school_id: 'sch-001',
        school_name: 'Kendriya Vidyalaya No. 1, Simrol',
        team_id: 'team-a',
        team_name: 'TEAM A – GREEN GUARDIANS',
        week_number: 3,
        month_year: 'November 2026',
        task_category: 'Task 3: Proper Garbage Disposal',
        title: 'Canteen Waste Segregation Audit',
        description: 'Monitored canteen lunch hour; instructed younger students on wet/dry split. Prevented plastic wrappers in organic food bin.',
        before_photo: '/assets/sample-school-waste.jpg',
        after_photo: '/assets/sample-school-waste.jpg',
        completion_date: '2026-11-20',
        status: 'verified_by_teacher',
        teacher_feedback: 'Demonstrated proactive peer leadership.',
        verified_by: 'Sunita Deshmukh',
        created_at: '2026-11-20T14:30:00.000Z'
      },
      {
        id: 'act-004',
        student_id: 'usr-student-01',
        student_name: 'Kabir Mehta',
        school_id: 'sch-001',
        school_name: 'Kendriya Vidyalaya No. 1, Simrol',
        team_id: 'team-a',
        team_name: 'TEAM A – GREEN GUARDIANS',
        week_number: 4,
        month_year: 'November 2026',
        task_category: 'Task 4: Smoke and Burning Prevention',
        title: 'Campus Perimeter Anti-Leaf Burning Inspection',
        description: 'Patrolled eastern boundary adjoining farmer fields. Intercepted heap of dry fallen leaves and redirected to school compost trench.',
        before_photo: '/assets/sample-school-smoke.jpg',
        after_photo: '/assets/sample-school-smoke.jpg',
        completion_date: '2026-11-27',
        status: 'submitted',
        teacher_feedback: null,
        verified_by: null,
        created_at: '2026-11-27T11:00:00.000Z'
      }
    ];
    changed = true;
  }

  if (changed) {
    saveDb();
    console.log('Database migrations applied successfully.');
  }
}

function initDb() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }

  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      db = JSON.parse(raw);
      console.log('Database loaded successfully from file.');
      runMigrations();
      return;
    } catch (e) {
      console.warn('Existing database corrupted or empty, re-seeding...', e.message);
    }
  }

  console.log('Seeding initial database for Project Prithvi...');
  const salt = bcrypt.genSaltSync(10);
  const defaultPasswordHash = bcrypt.hashSync('Prithvi@2026', salt);

  const initialUsers = [
    {
      id: 'usr-admin-01',
      full_name: 'Dr. Vikram Seth',
      email: 'admin@prithvi.org',
      mobile: '9826011223',
      password_hash: defaultPasswordHash,
      address: '74 Paryavaran Bhawan, Race Course Road',
      city: 'Indore',
      pincode: '452001',
      role: 'admin',
      status: 'active',
      reward_points: 0,
      xp: 450,
      verified: true,
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'usr-citizen-01',
      full_name: 'Aarav Sharma',
      email: 'citizen@prithvi.org',
      mobile: '9876543210',
      password_hash: defaultPasswordHash,
      address: 'Flat 402, Shivalik Residency, Scheme 54',
      city: 'Indore',
      pincode: '452010',
      role: 'citizen',
      status: 'active',
      reward_points: 240,
      xp: 165, // Trusted Contributor (150-299)
      verified: true,
      created_at: '2026-11-05T09:30:00.000Z'
    },
    {
      id: 'usr-auth-01',
      full_name: 'Rajesh Verma (IMC Officer)',
      email: 'authority@prithvi.org',
      mobile: '9893012345',
      password_hash: defaultPasswordHash,
      address: 'Zone 7 Municipal Office, Navlakha',
      city: 'Indore',
      pincode: '452001',
      role: 'authority',
      authority_type: 'non-agri',
      status: 'active',
      reward_points: 0,
      xp: 100,
      verified: true,
      created_at: '2026-11-02T11:00:00.000Z'
    },
    {
      id: 'usr-school-01',
      full_name: 'Sunita Deshmukh',
      email: 'school@prithvi.org',
      mobile: '9425098765',
      password_hash: defaultPasswordHash,
      address: 'Kendriya Vidyalaya No. 1, IIT Simrol Campus',
      city: 'Indore',
      pincode: '452020',
      role: 'school',
      status: 'active',
      reward_points: 0,
      xp: 120,
      verified: true,
      created_at: '2026-11-03T08:15:00.000Z'
    }
  ];

  const initialCategories = [
    {
      id: 'cat-non-agri',
      name: 'Non-Agricultural Waste',
      slug: 'non-agri',
      description: 'Household waste, plastic packaging, paper & cardboard, scrap metals, glass bottles, and municipal dry recyclables.',
      target_authority: 'Indore Municipal Corporation (Swachh Indore Wing)',
      points_per_kg: 10,
      active: true
    },
    {
      id: 'cat-agri',
      name: 'Agricultural Waste',
      slug: 'agri',
      description: 'Crop residues (parali/stubble), agricultural plant waste, organic farm residues, bagasse, and agro-processing by-products.',
      target_authority: 'MP Krishi Bio-Energy & Agricultural Aggregators',
      points_per_kg: 8,
      active: true
    },
    {
      id: 'cat-ewaste',
      name: 'E-Waste',
      slug: 'e-waste',
      description: 'Old smartphones, discarded computers/laptops, electronic accessories, chargers, circuit boards, batteries, and appliances.',
      target_authority: 'EcoRecycle CPCB-Authorised E-Waste Recycler',
      points_per_kg: 50,
      active: true
    }
  ];

  const initialAuthorities = [
    {
      id: 'auth-imc-01',
      user_id: 'usr-auth-01',
      name: 'Indore Municipal Corporation (Waste Management Dept)',
      category_handled: 'non-agri',
      contact_person: 'Rajesh Verma (Zone Superintendent)',
      phone: '+91 731 253 4567',
      email: 'swachh.indore@mpurban.gov.in',
      service_areas: ['452001', '452002', '452003', '452007', '452010', '452011', '452016', '452020'],
      status: 'approved',
      created_at: '2026-11-02T11:00:00.000Z'
    },
    {
      id: 'auth-agri-01',
      user_id: null,
      name: 'Madhya Pradesh Krishi Bio-Energy & Bio-Char Collection Cell',
      category_handled: 'agri',
      contact_person: 'Dr. Mahendra Patidar (Zonal Coordinator)',
      phone: '+91 731 289 1122',
      email: 'agri.residue@mpkrishi.org',
      service_areas: ['452001', '452010', '452016', '452020', '453001', '453111', '453115'],
      status: 'approved',
      created_at: '2026-11-02T11:30:00.000Z'
    },
    {
      id: 'auth-ewaste-01',
      user_id: null,
      name: 'EcoRecycle Green CPCB-Authorised E-Waste Recovery Centre',
      category_handled: 'e-waste',
      contact_person: 'Pooja Iyer (Facility Director)',
      phone: '+91 731 422 9900',
      email: 'ewaste.recycling@ecorecycle.in',
      service_areas: ['452001', '452002', '452003', '452010', '452016', '452020', 'All PIN Codes'],
      status: 'approved',
      created_at: '2026-11-02T12:00:00.000Z'
    }
  ];

  const initialRequests = [
    {
      id: 'REQ-2026-001',
      user_id: 'usr-citizen-01',
      user_name: 'Aarav Sharma',
      user_mobile: '9876543210',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Plastic & Cardboard Cartons',
      estimated_qty: 12.5,
      unit: 'kg',
      address: 'Flat 402, Shivalik Residency, Scheme 54',
      city: 'Indore',
      pincode: '452010',
      preferred_date: '2026-11-12',
      photo_url: '/assets/sample-plastic.jpg',
      description: 'Clean segregated dry plastics and folded corrugated cardboard boxes.',
      status: 'Verified',
      assigned_authority_id: 'auth-imc-01',
      authority_name: 'Indore Municipal Corporation (Waste Management Dept)',
      scheduled_date: '2026-11-13',
      verified_qty: 14.0,
      verified_points: 140,
      verification_notes: 'Segregation quality A+. Weighing scale certified.',
      verification_photo: '/assets/sample-receipt1.jpg',
      created_at: '2026-11-10T14:20:00.000Z',
      updated_at: '2026-11-13T16:45:00.000Z'
    },
    {
      id: 'REQ-2026-002',
      user_id: 'usr-citizen-01',
      user_name: 'Aarav Sharma',
      user_mobile: '9876543210',
      category_id: 'cat-ewaste',
      category_name: 'E-Waste',
      waste_type: 'Old Laptops & Mobile Batteries',
      estimated_qty: 2.0,
      unit: 'kg',
      address: 'Flat 402, Shivalik Residency, Scheme 54',
      city: 'Indore',
      pincode: '452010',
      preferred_date: '2026-11-20',
      photo_url: '/assets/sample-ewaste.jpg',
      description: '2 decommissioned Dell laptops with swollen li-ion batteries removed.',
      status: 'Verified',
      assigned_authority_id: 'auth-ewaste-01',
      authority_name: 'EcoRecycle Green CPCB-Authorised E-Waste Recovery Centre',
      scheduled_date: '2026-11-21',
      verified_qty: 2.0,
      verified_points: 100,
      verification_notes: 'Hazardous materials secured. Battery health decommissioned.',
      verification_photo: '/assets/sample-receipt2.jpg',
      created_at: '2026-11-18T11:00:00.000Z',
      updated_at: '2026-11-21T15:10:00.000Z'
    },
    {
      id: 'REQ-2026-003',
      user_id: 'usr-citizen-01',
      user_name: 'Aarav Sharma',
      user_mobile: '9876543210',
      category_id: 'cat-agri',
      category_name: 'Agricultural Waste',
      waste_type: 'Dry Crop Stubble & Garden Prunings',
      estimated_qty: 25.0,
      unit: 'kg',
      address: 'Plot 18, Simrol Agro Belt',
      city: 'Indore',
      pincode: '452020',
      preferred_date: '2026-11-28',
      photo_url: '/assets/sample-agri.jpg',
      description: 'Dry organic residue ready for biochar conversion rather than burning.',
      status: 'Collection Scheduled',
      assigned_authority_id: 'auth-agri-01',
      authority_name: 'Madhya Pradesh Krishi Bio-Energy & Bio-Char Collection Cell',
      scheduled_date: '2026-11-30',
      verified_qty: null,
      verified_points: 0,
      verification_notes: null,
      verification_photo: null,
      created_at: '2026-11-27T08:30:00.000Z',
      updated_at: '2026-11-28T10:00:00.000Z'
    },
    {
      id: 'REQ-2026-004',
      user_id: 'usr-citizen-01',
      user_name: 'Aarav Sharma',
      user_mobile: '9876543210',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Metal Scrap & Beverage Cans',
      estimated_qty: 8.0,
      unit: 'kg',
      address: 'Flat 402, Shivalik Residency, Scheme 54',
      city: 'Indore',
      pincode: '452010',
      preferred_date: '2026-12-02',
      photo_url: '/assets/sample-metal.jpg',
      description: 'Aluminium cans and rusted iron wire offcuts.',
      status: 'Submitted',
      assigned_authority_id: 'auth-imc-01',
      authority_name: 'Indore Municipal Corporation (Waste Management Dept)',
      scheduled_date: null,
      verified_qty: null,
      verified_points: 0,
      verification_notes: null,
      verification_photo: null,
      created_at: '2026-11-29T16:00:00.000Z',
      updated_at: '2026-11-29T16:00:00.000Z'
    }
  ];

  const initialRewardTransactions = [
    {
      id: 'rtx-001',
      user_id: 'usr-citizen-01',
      request_id: 'REQ-2026-001',
      points: 140,
      type: 'credit',
      description: 'Verified collection: 14.0 kg Non-Agricultural Waste',
      created_at: '2026-11-13T16:45:00.000Z'
    },
    {
      id: 'rtx-002',
      user_id: 'usr-citizen-01',
      request_id: 'REQ-2026-002',
      points: 100,
      type: 'credit',
      description: 'Verified collection: 2.0 kg E-Waste (High recyclability bonus)',
      created_at: '2026-11-21T15:10:00.000Z'
    }
  ];

  const initialXpTransactions = [
    {
      id: 'xptx-001',
      user_id: 'usr-citizen-01',
      request_id: null,
      xp: 20,
      reason: 'Account registration and profile verification',
      created_at: '2026-11-05T09:30:00.000Z'
    },
    {
      id: 'xptx-002',
      user_id: 'usr-citizen-01',
      request_id: 'REQ-2026-001',
      xp: 30,
      reason: 'First verified waste collection milestone',
      created_at: '2026-11-13T16:45:00.000Z'
    },
    {
      id: 'xptx-003',
      user_id: 'usr-citizen-01',
      request_id: 'REQ-2026-001',
      xp: 5,
      reason: 'Correct waste categorization audit passed',
      created_at: '2026-11-13T16:45:00.000Z'
    },
    {
      id: 'xptx-004',
      user_id: 'usr-citizen-01',
      request_id: 'REQ-2026-002',
      xp: 10,
      reason: 'Subsequent verified collection',
      created_at: '2026-11-21T15:10:00.000Z'
    },
    {
      id: 'xptx-005',
      user_id: 'usr-citizen-01',
      request_id: null,
      xp: 20,
      reason: 'Verified community participation in zero-burning drive',
      created_at: '2026-11-25T11:00:00.000Z'
    },
    {
      id: 'xptx-006',
      user_id: 'usr-citizen-01',
      request_id: null,
      xp: 80,
      reason: 'Consistent participation across municipal & e-waste drives',
      created_at: '2026-11-28T10:00:00.000Z'
    }
  ];

  const initialProducts = [
    {
      id: 'prod-001',
      name: 'Eco-Friendly Recycled Notebooks (Pack of 3)',
      category: 'Stationery',
      description: '100% post-consumer recycled unbleached paper notebooks, Smyth-sewn binding with vegetable ink ruling.',
      points: 50,
      stock: 45,
      image_icon: 'notebook',
      active: true,
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'prod-002',
      name: 'Plantable Seed Pencils & Pens Set (10 Pcs)',
      category: 'Stationery',
      description: 'Made from recycled newspaper with seed capsules (Basil, Tomato, Marigold) embedded at the tip.',
      points: 35,
      stock: 60,
      image_icon: 'pencil',
      active: true,
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'prod-003',
      name: 'Thermal Insulated Stainless Steel Bottle (750ml)',
      category: 'Daily Essentials',
      description: 'Double-walled food grade SUS304 insulated flask. Keeps cold 24 hrs, hot 12 hrs. Zero plastic.',
      points: 120,
      stock: 25,
      image_icon: 'bottle',
      active: true,
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'prod-004',
      name: 'Heavy-Duty Organic Jute Tote Bags (Set of 2)',
      category: 'Daily Essentials',
      description: 'Biodegradable hand-stitched jute bags with reinforced cotton handles. Supports up to 15 kg grocery load.',
      points: 40,
      stock: 80,
      image_icon: 'bag',
      active: true,
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'prod-005',
      name: 'Bamboo Household Essentials Kit',
      category: 'Household',
      description: 'Includes 4 biodegradable bamboo charcoal toothbrushes, 1 organic dish brush, and 2 bamboo loofahs.',
      points: 60,
      stock: 30,
      image_icon: 'bamboo',
      active: true,
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'prod-006',
      name: 'Smart Aerated Home Compost Bin (15L)',
      category: 'Waste Management',
      description: 'Odor-free dual aeration home composter with tap for microbial liquid fertilizer collection.',
      points: 200,
      stock: 12,
      image_icon: 'compost',
      active: true,
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'prod-007',
      name: 'Native Medicinal Sapling Grow Kit (Neem & Tulsi)',
      category: 'Green Living',
      description: 'Two indigenous saplings with biodegradable coco-peat pots, organic vermicompost, and guide.',
      points: 45,
      stock: 50,
      image_icon: 'plant',
      active: true,
      created_at: '2026-11-01T10:00:00.000Z'
    }
  ];

  const initialRedemptions = [];

  const initialSchools = [
    {
      id: 'sch-001',
      name: 'Kendriya Vidyalaya No. 1, Simrol',
      code: 'KV-IND-01',
      city: 'Indore',
      pincode: '452020',
      contact_teacher: 'Sunita Deshmukh',
      email: 'school@prithvi.org',
      phone: '9425098765',
      created_at: '2026-11-03T08:15:00.000Z'
    }
  ];

  const initialTeams = [
    {
      id: 'team-a',
      school_id: 'sch-001',
      team_key: 'A',
      name: 'TEAM A – GREEN GUARDIANS',
      theme_color: '#16a34a',
      description: 'Specialized in indigenous tree plantation, canopy expansion, sapling nursing, and micro-irrigation.',
      leader_name: 'Ananya Sharma (Class 10A)',
      members_count: 8,
      created_at: '2026-11-03T08:30:00.000Z'
    },
    {
      id: 'team-b',
      school_id: 'sch-001',
      team_key: 'B',
      name: 'TEAM B – DUST BUSTERS',
      theme_color: '#ca8a04',
      description: 'Dedicated to particulate matter suppression, damp corridor hygiene, gravel mulching, and dusty patch mitigation.',
      leader_name: 'Rohan Joshi (Class 10B)',
      members_count: 8,
      created_at: '2026-11-03T08:30:00.000Z'
    },
    {
      id: 'team-c',
      school_id: 'sch-001',
      team_key: 'C',
      name: 'TEAM C – WASTE MANAGEMENT TEAM',
      theme_color: '#2563eb',
      description: 'Custodians of 3-bin waste segregation, campus litter eradication, mid-day meal organic composting, and recyclables audit.',
      leader_name: 'Isha Patel (Class 9A)',
      members_count: 8,
      created_at: '2026-11-03T08:30:00.000Z'
    },
    {
      id: 'team-d',
      school_id: 'sch-001',
      team_key: 'D',
      name: 'TEAM D – SMOKE PREVENTION TEAM',
      theme_color: '#dc2626',
      description: 'Vigilant campus boundary patrol against open dry leaf burning, municipal garbage bonfire deterrence, and air smoke auditing.',
      leader_name: 'Devansh Tiwari (Class 9B)',
      members_count: 8,
      created_at: '2026-11-03T08:30:00.000Z'
    }
  ];

  const initialStudents = [
    // Team A
    { id: 'std-01', school_id: 'sch-001', team_id: 'team-a', name: 'Ananya Sharma', class_grade: 'Class 10A', roll_no: '101' },
    { id: 'std-02', school_id: 'sch-001', team_id: 'team-a', name: 'Kabir Mehta', class_grade: 'Class 10A', roll_no: '102' },
    { id: 'std-03', school_id: 'sch-001', team_id: 'team-a', name: 'Sneha Rao', class_grade: 'Class 9A', roll_no: '201' },
    { id: 'std-04', school_id: 'sch-001', team_id: 'team-a', name: 'Tarun Verma', class_grade: 'Class 9B', roll_no: '202' },

    // Team B
    { id: 'std-05', school_id: 'sch-001', team_id: 'team-b', name: 'Rohan Joshi', class_grade: 'Class 10B', roll_no: '105' },
    { id: 'std-06', school_id: 'sch-001', team_id: 'team-b', name: 'Priya Kulkarni', class_grade: 'Class 10B', roll_no: '106' },
    { id: 'std-07', school_id: 'sch-001', team_id: 'team-b', name: 'Yuvraj Singh', class_grade: 'Class 9A', roll_no: '205' },
    { id: 'std-08', school_id: 'sch-001', team_id: 'team-b', name: 'Divya Nair', class_grade: 'Class 9B', roll_no: '206' },

    // Team C
    { id: 'std-09', school_id: 'sch-001', team_id: 'team-c', name: 'Isha Patel', class_grade: 'Class 9A', roll_no: '209' },
    { id: 'std-10', school_id: 'sch-001', team_id: 'team-c', name: 'Manish Chouhan', class_grade: 'Class 10A', roll_no: '109' },
    { id: 'std-11', school_id: 'sch-001', team_id: 'team-c', name: 'Kavita Sen', class_grade: 'Class 9B', roll_no: '210' },
    { id: 'std-12', school_id: 'sch-001', team_id: 'team-c', name: 'Arnav Gupta', class_grade: 'Class 10B', roll_no: '110' },

    // Team D
    { id: 'std-13', school_id: 'sch-001', team_id: 'team-d', name: 'Devansh Tiwari', class_grade: 'Class 9B', roll_no: '215' },
    { id: 'std-14', school_id: 'sch-001', team_id: 'team-d', name: 'Megha Trivedi', class_grade: 'Class 10A', roll_no: '114' },
    { id: 'std-15', school_id: 'sch-001', team_id: 'team-d', name: 'Sameer Qureshi', class_grade: 'Class 9A', roll_no: '216' },
    { id: 'std-16', school_id: 'sch-001', team_id: 'team-d', name: 'Ritu Solanki', class_grade: 'Class 10B', roll_no: '115' }
  ];

  // Evaluations for November 2026 (Weeks 1 to 3 completed; Week 4 in progress/evaluated)
  const initialEvaluations = [
    // --- WEEK 1 ---
    // Team A: Plantation & Watering
    {
      id: 'eval-w1-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'TEAM A – GREEN GUARDIANS',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 28, // max 30
      score_impact: 29,     // max 30 (40 saplings watered, 15 planted)
      score_regularity: 14, // max 15
      score_participation: 14, // max 15
      score_documentation: 9, // max 10
      total_score: 94,
      remarks: 'Superb initiative! 15 native neem & peepal saplings planted along west boundary with drip trenching.',
      evidence_photo: '/assets/sample-school-plant.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-08T14:00:00.000Z'
    },
    // Team B: Dust Control
    {
      id: 'eval-w1-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'TEAM B – DUST BUSTERS',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 27,
      score_impact: 26,
      score_regularity: 13,
      score_participation: 14,
      score_documentation: 8,
      total_score: 88,
      remarks: 'Moistened football ground buffer zone and conducted supervised damp mopping in 12 classrooms.',
      evidence_photo: '/assets/sample-school-dust.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-08T14:30:00.000Z'
    },
    // Team C: Garbage Disposal
    {
      id: 'eval-w1-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'TEAM C – WASTE MANAGEMENT TEAM',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 29,
      score_impact: 28,
      score_regularity: 15,
      score_participation: 14,
      score_documentation: 9,
      total_score: 95,
      remarks: 'Restructured canteen waste bins into 3 color-coded streams. Zero food waste dumped into open grounds.',
      evidence_photo: '/assets/sample-school-waste.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-08T15:00:00.000Z'
    },
    // Team D: Smoke Prevention
    {
      id: 'eval-w1-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'TEAM D – SMOKE PREVENTION TEAM',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 26,
      score_impact: 27,
      score_regularity: 14,
      score_participation: 13,
      score_documentation: 9,
      total_score: 89,
      remarks: 'Intercepted dry leaves gathering at south gate; redirected 3 large heaps directly to school compost pit.',
      evidence_photo: '/assets/sample-school-smoke.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-08T15:30:00.000Z'
    },

    // --- WEEK 2 (Rotated) ---
    // Team A: Dust Control
    {
      id: 'eval-w2-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'TEAM A – GREEN GUARDIANS',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 28,
      score_impact: 27,
      score_regularity: 14,
      score_participation: 14,
      score_documentation: 9,
      total_score: 92,
      remarks: 'Identified 4 bare earth hotspots near bus stop and mulched with leaf litter to suppress loose airborne dust.',
      evidence_photo: '/assets/sample-school-dust.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-15T14:00:00.000Z'
    },
    // Team B: Garbage Disposal
    {
      id: 'eval-w2-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'TEAM B – DUST BUSTERS',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 27,
      score_impact: 28,
      score_regularity: 14,
      score_participation: 13,
      score_documentation: 8,
      total_score: 90,
      remarks: 'Inspected 24 classroom bins; sorted 18 kg paper scraps for recycling unit.',
      evidence_photo: '/assets/sample-school-waste.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-15T14:30:00.000Z'
    },
    // Team C: Smoke Prevention
    {
      id: 'eval-w2-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'TEAM C – WASTE MANAGEMENT TEAM',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 28,
      score_impact: 28,
      score_regularity: 14,
      score_participation: 15,
      score_documentation: 9,
      total_score: 94,
      remarks: 'Conducted anti-burning pledge in morning assembly. Zero smoke incidents reported inside 500m radius.',
      evidence_photo: '/assets/sample-school-smoke.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-15T15:00:00.000Z'
    },
    // Team D: Plantation & Watering
    {
      id: 'eval-w2-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'TEAM D – SMOKE PREVENTION TEAM',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 28,
      score_impact: 29,
      score_regularity: 14,
      score_participation: 14,
      score_documentation: 8,
      total_score: 93,
      remarks: 'Installed protective bamboo tree guards around 25 young saplings; maintained 100% survival rate.',
      evidence_photo: '/assets/sample-school-plant.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-15T15:30:00.000Z'
    },

    // --- WEEK 3 (Rotated) ---
    // Team A: Garbage Disposal
    {
      id: 'eval-w3-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'TEAM A – GREEN GUARDIANS',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 29,
      score_impact: 29,
      score_regularity: 15,
      score_participation: 15,
      score_documentation: 10,
      total_score: 98,
      remarks: 'Outstanding performance! Audited total campus waste: 92% segregation efficiency achieved.',
      evidence_photo: '/assets/sample-school-waste.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-22T14:00:00.000Z'
    },
    // Team B: Smoke Prevention
    {
      id: 'eval-w3-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'TEAM B – DUST BUSTERS',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 28,
      score_impact: 28,
      score_regularity: 14,
      score_participation: 13,
      score_documentation: 9,
      total_score: 92,
      remarks: 'Surveyed neighboring farmer fields; counselled against stubble burning and provided composting contacts.',
      evidence_photo: '/assets/sample-school-smoke.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-22T14:30:00.000Z'
    },
    // Team C: Plantation & Watering
    {
      id: 'eval-w3-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'TEAM C – WASTE MANAGEMENT TEAM',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 27,
      score_impact: 27,
      score_regularity: 14,
      score_participation: 14,
      score_documentation: 8,
      total_score: 90,
      remarks: 'Watered botanical herb garden; enriched soil with school vermicompost.',
      evidence_photo: '/assets/sample-school-plant.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-22T15:00:00.000Z'
    },
    // Team D: Dust Control
    {
      id: 'eval-w3-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'TEAM D – SMOKE PREVENTION TEAM',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 27,
      score_impact: 28,
      score_regularity: 13,
      score_participation: 14,
      score_documentation: 9,
      total_score: 91,
      remarks: 'Sprinkled water on dry assembly ground early morning; noticeable reduction in particulate dust suspended.',
      evidence_photo: '/assets/sample-school-dust.jpg',
      verified_by_teacher: 'Sunita Deshmukh',
      created_at: '2026-11-22T15:30:00.000Z'
    }
  ];

  const initialPrizes = [
    {
      id: 'prz-oct-2026',
      school_id: 'sch-001',
      month_year: 'October 2026',
      winning_team_id: 'team-a',
      winning_team_name: 'TEAM A – GREEN GUARDIANS',
      total_score: 382,
      prize_description: 'Annual Green Trophy, Eco-Stationery Hamper, and Organic Seed Kits',
      awarded_at: '2026-10-31T12:00:00.000Z'
    }
  ];

  const initialNotifications = [
    {
      id: 'notif-001',
      user_id: 'usr-citizen-01',
      title: 'Collection Verified & Reward Credited!',
      message: 'Your waste request REQ-2026-001 (14.0 kg Non-Agri) was verified by Indore Municipal Corporation. +140 Reward Points and +35 XP credited.',
      type: 'reward',
      read: false,
      created_at: '2026-11-13T16:45:00.000Z'
    },
    {
      id: 'notif-002',
      user_id: 'usr-citizen-01',
      title: 'E-Waste Safely Recycled',
      message: 'Your e-waste request REQ-2026-002 was verified by EcoRecycle. +100 Reward Points and +10 XP credited.',
      type: 'reward',
      read: false,
      created_at: '2026-11-21T15:10:00.000Z'
    },
    {
      id: 'notif-003',
      user_id: 'usr-citizen-01',
      title: 'Collection Scheduled',
      message: 'Agricultural waste collection REQ-2026-003 has been scheduled for 2026-11-30 by MP Krishi Bio-Energy.',
      type: 'status',
      read: true,
      created_at: '2026-11-28T10:00:00.000Z'
    }
  ];

  const initialAuditLogs = [
    {
      id: 'aud-001',
      actor_id: 'usr-admin-01',
      actor_name: 'Dr. Vikram Seth',
      action: 'SYSTEM_INIT',
      details: 'Platform initialized with Project Prithvi core entities and default authorities.',
      ip: '127.0.0.1',
      created_at: '2026-11-01T10:00:00.000Z'
    },
    {
      id: 'aud-002',
      actor_id: 'usr-auth-01',
      actor_name: 'Rajesh Verma (IMC Officer)',
      action: 'COLLECTION_VERIFIED',
      details: 'Verified REQ-2026-001: 14.0 kg dry plastic/cardboard. Awarded 140 pts to Aarav Sharma.',
      ip: '127.0.0.1',
      created_at: '2026-11-13T16:45:00.000Z'
    }
  ];

  const initialSettings = {
    reward_rates: {
      'cat-non-agri': 10, // pts per kg
      'cat-agri': 8,       // pts per kg
      'cat-ewaste': 50     // pts per kg
    },
    xp_rates: {
      registration: 20,
      first_collection: 30,
      subsequent_collection: 10,
      consistent_bonus: 15,
      correct_categorization: 5,
      community_contribution: 20
    },
    platform_name: 'Project Prithvi – Smart Waste & Pollution Control',
    demo_mode: true,
    allow_authority_self_signup: true
  };

  db = {
    users: initialUsers,
    categories: initialCategories,
    authorities: initialAuthorities,
    requests: initialRequests,
    reward_transactions: initialRewardTransactions,
    xp_transactions: initialXpTransactions,
    products: initialProducts,
    redemptions: initialRedemptions,
    schools: initialSchools,
    teams: initialTeams,
    students: initialStudents,
    evaluations: initialEvaluations,
    prizes: initialPrizes,
    notifications: initialNotifications,
    audit_logs: initialAuditLogs,
    settings: initialSettings
  };

  saveDb();
  console.log('Project Prithvi database seeded and saved successfully.');
}

// Helper query functions
const dbService = {
  init() {
    initDb();
  },

  getAll(table) {
    if (!db[table]) return [];
    return db[table];
  },

  getById(table, id) {
    if (!db[table]) return null;
    return db[table].find(item => item.id === id) || null;
  },

  find(table, predicate) {
    if (!db[table]) return null;
    return db[table].find(predicate) || null;
  },

  filter(table, predicate) {
    if (!db[table]) return [];
    return db[table].filter(predicate);
  },

  insert(table, item) {
    if (!db[table]) db[table] = [];
    if (!item.id) item.id = uuidv4();
    if (!item.created_at) item.created_at = new Date().toISOString();
    db[table].unshift(item);
    saveDb();
    return item;
  },

  update(table, id, updates) {
    if (!db[table]) return null;
    const index = db[table].findIndex(item => item.id === id);
    if (index === -1) return null;
    db[table][index] = { ...db[table][index], ...updates, updated_at: new Date().toISOString() };
    saveDb();
    return db[table][index];
  },

  delete(table, id) {
    if (!db[table]) return false;
    const initialLen = db[table].length;
    db[table] = db[table].filter(item => item.id !== id);
    if (db[table].length !== initialLen) {
      saveDb();
      return true;
    }
    return false;
  },

  getSettings() {
    return db.settings || {};
  },

  updateSettings(updates) {
    db.settings = { ...db.settings, ...updates, updated_at: new Date().toISOString() };
    saveDb();
    return db.settings;
  },

  audit(actorId, actorName, action, details, ip = '127.0.0.1') {
    const log = {
      id: 'aud-' + uuidv4().slice(0, 8),
      actor_id: actorId || 'system',
      actor_name: actorName || 'System',
      action,
      details,
      ip,
      created_at: new Date().toISOString()
    };
    if (!db.audit_logs) db.audit_logs = [];
    db.audit_logs.unshift(log);
    saveDb();
    return log;
  },

  addNotification(userId, title, message, type = 'info', relatedId = null) {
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
    if (!db.notifications) db.notifications = [];
    db.notifications.unshift(notif);
    saveDb();
    return notif;
  },

  // Calculate XP Level and Title
  getXpLevel(xp) {
    if (xp >= 300) {
      return {
        level: 'Eco Champion',
        badge: 'ECO_CHAMPION',
        min: 300,
        next: null,
        progress: 100,
        color: '#16a34a'
      };
    }
    if (xp >= 150) {
      return {
        level: 'Trusted Contributor',
        badge: 'TRUSTED_CONTRIBUTOR',
        min: 150,
        next: 300,
        progress: Math.min(100, Math.round(((xp - 150) / 150) * 100)),
        color: '#2563eb'
      };
    }
    if (xp >= 50) {
      return {
        level: 'Active Contributor',
        badge: 'ACTIVE_CONTRIBUTOR',
        min: 50,
        next: 150,
        progress: Math.min(100, Math.round(((xp - 50) / 100) * 100)),
        color: '#d97706'
      };
    }
    return {
      level: 'New Contributor',
      badge: 'NEW_CONTRIBUTOR',
      min: 0,
      next: 50,
      progress: Math.min(100, Math.round((xp / 50) * 100)),
      color: '#64748b'
    };
  },

  // Task Rotation Helper (Requirements Section 11):
  // Week 1: Team A -> Task 1, Team B -> Task 2, Team C -> Task 3, Team D -> Task 4
  // Week 2: Team A -> Task 2, Team B -> Task 3, Team C -> Task 4, Team D -> Task 1
  // Week 3: Team A -> Task 3, Team B -> Task 4, Team C -> Task 1, Team D -> Task 2
  // Week 4: Team A -> Task 4, Team B -> Task 1, Team C -> Task 2, Team D -> Task 3
  getAssignedTask(teamKey, weekNumber) {
    const tasks = [
      'Task 1: Plantation and Watering',
      'Task 2: Dust Control',
      'Task 3: Proper Garbage Disposal',
      'Task 4: Smoke and Burning Prevention'
    ];
    // Offsets for teams A, B, C, D
    const teamOffsets = { 'A': 0, 'B': 1, 'C': 2, 'D': 3 };
    const baseOffset = teamOffsets[teamKey.toUpperCase()] !== undefined ? teamOffsets[teamKey.toUpperCase()] : 0;
    const weekIndex = (weekNumber - 1) % 4; // 0, 1, 2, 3
    const taskIndex = (baseOffset + weekIndex) % 4;
    return tasks[taskIndex];
  }
};

module.exports = dbService;
