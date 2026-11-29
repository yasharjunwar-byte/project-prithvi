/**
 * clean_and_provision.js
 * Comprehensive demo data cleanup and Super Administrator provisioning script for Project Prithvi
 */
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');

const DB_FILE = path.join(__dirname, '..', 'data', 'prithvi_db.json');
const BACKUP_FILE = path.join(__dirname, '..', 'data', 'backup_prithvi_db_pre_cleanup.json');

// Ensure backup exists
if (!fs.existsSync(BACKUP_FILE)) {
  fs.copyFileSync(DB_FILE, BACKUP_FILE);
  console.log('Created pre-cleanup backup at:', BACKUP_FILE);
}

let db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));

console.log('Initial user count:', db.users ? db.users.length : 0);

// 1. Temporary admin passwords
const KSHITIJ_TEMP_PASS = 'Prithvi!KX29#Green7';
const YASH_TEMP_PASS = 'Prithvi!YA84#Earth6';

const kshitijHash = bcrypt.hashSync(KSHITIJ_TEMP_PASS, 10);
const yashHash = bcrypt.hashSync(YASH_TEMP_PASS, 10);

// 2. Prepare the two genuine Super Administrator accounts
const adminKshitij = {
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

const adminYash = {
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

// 3. Keep ONLY the two Super Administrator accounts
db.users = [adminKshitij, adminYash];

// 4. Clean out all demo tables
db.authorities = [];
db.requests = [];
db.reward_transactions = [];
db.xp_transactions = [];
db.products = [];
db.redemptions = [];
db.schools = [];
db.teams = [];
db.students = [];
db.evaluations = [];
db.prizes = [];
db.notifications = [];
db.student_activities = [];
db.parent_student_links = [];
db.announcements = [];
db.gallery = [];
db.milestones = [];
db.achievements = [];

// 5. Audit logs: Record provisioning
db.audit_logs = [
  {
    id: 'audit-prov-001',
    user_id: 'usr-admin-kshitij',
    user_name: 'Kshitij Pawar',
    action: 'ADMIN_PROVISIONED',
    details: 'Super Administrator account provisioned (kshitij6109@gmail.com) with temporary password and mandatory change policy.',
    timestamp: new Date().toISOString()
  },
  {
    id: 'audit-prov-002',
    user_id: 'usr-admin-yash',
    user_name: 'Yash Arjunwar',
    action: 'ADMIN_PROVISIONED',
    details: 'Super Administrator account provisioned (arjunwaryash@gmail.com) with temporary password and mandatory change policy.',
    timestamp: new Date().toISOString()
  }
];

// 6. Preserve genuine Waste Categories (structure)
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
  }
];

// 7. Founder Profiles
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

// 8. Site Content (CMS)
db.site_content = {
  project_name: 'PROJECT PRITHVI',
  tagline: 'Innovating for a Greener Tomorrow.',
  institution: 'PM SHRI Kendriya Vidyalaya Balaghat',
  supporting_statement: 'Driven by ideas. Built through innovation. Inspired by our planet.',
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
  faqs: [
    {
      q: 'What is Project Prithvi?',
      a: 'Project Prithvi is a comprehensive environmental technology platform connecting citizens, students, schools, municipal corporations, gaushalas, and certified recyclers for digital waste collection, verification, rewards, and school-based pollution control.'
    },
    {
      q: 'How do citizens submit waste for collection?',
      a: 'Registered citizens can submit requests across three waste categories: Non-Agricultural Waste, Agricultural Waste, and E-Waste. The system automatically routes the request to authorized collection partners based on category and location.'
    },
    {
      q: 'How does the student and school initiative work?',
      a: 'Students participate in practical 4-week environmental activities covering Tree Plantation, Dust Control, Proper Garbage Disposal, and Smoke & Burning Prevention, supervised and verified by educators.'
    },
    {
      q: 'How are rewards earned and redeemed?',
      a: 'Every verified waste collection and completed school task awards Reward Points and XP, which can be tracked on the user dashboard and redeemed in the Rewards Store.'
    }
  ]
};

// 9. Save database
fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf8');

console.log('Cleanup and Provisioning Complete:');
console.log('- Users in DB:', db.users.length);
console.log('- Demo requests:', db.requests.length);
console.log('- Demo authorities:', db.authorities.length);
console.log('- Demo student activities:', db.student_activities.length);
console.log('- Demo redemptions:', db.redemptions.length);
console.log('- Super Administrators configured:', db.users.map(u => ({ name: u.full_name, email: u.email, role: u.role, must_change_password: u.must_change_password })));
