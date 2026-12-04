/**
 * data/seed_dec2026.js
 * Idempotent, additive seed for November 2026 (PM SHRI KV Balaghat full cycle + Winner)
 * and December 2026 (KV Balaghat ongoing, MVM & Sandipani starter data with no photos,
 * plus local Balaghat citizen waste contributors and local collection authorities).
 */
const bcrypt = require('bcryptjs');

function pushUniqueById(list, item) {
  if (!Array.isArray(list)) return false;
  if (list.some(x => x && x.id === item.id)) return false;
  list.push(item);
  return true;
}

function updateIfExists(list, id, patch) {
  if (!Array.isArray(list)) return false;
  const idx = list.findIndex(x => x && x.id === id);
  if (idx === -1) return false;
  list[idx] = { ...list[idx], ...patch };
  return true;
}

function applyDec2026Seed(db, options = {}) {
  if (!db) return false;
  if (!options.force && db.settings && db.settings.seed_dec2026_activity_wave) {
    return false;
  }

  let changed = false;
  const required = [
    'users', 'authorities', 'requests', 'reward_transactions', 'xp_transactions',
    'schools', 'teams', 'evaluations', 'prizes', 'student_activities',
    'gallery', 'milestones', 'achievements', 'notifications', 'audit_logs'
  ];
  for (const tbl of required) {
    if (!Array.isArray(db[tbl])) {
      db[tbl] = [];
      changed = true;
    }
  }
  if (!db.settings) db.settings = {};

  const getStu = (id) => db.users.find(u => u && u.id === id) || {};

  // 1. Approved Local Balaghat Collection Authorities
  const authoritiesSeed = [
    {
      id: 'auth-bmc-swachh',
      user_id: null,
      name: 'Balaghat Municipal Corporation Swachhata Cell',
      category_handled: 'non-agri',
      org_type: 'Municipal Solid Waste Authority',
      org_reg_no: 'BMC-SWM-481001',
      contact_person: 'Sanitation Inspector Ward Circle, Balaghat',
      phone: '07632240100',
      email: 'swachhata.balaghat@mpurban.gov.in',
      service_areas: ['481001', '481102'],
      status: 'approved',
      created_at: '2026-10-25T09:00:00.000Z'
    },
    {
      id: 'auth-bharweli-ewaste',
      user_id: null,
      name: 'Bharweli E-Waste & Recyclers Kendra',
      category_handled: 'e-waste',
      org_type: 'Authorized E-Waste Recycler',
      org_reg_no: 'MPPCB-EW-BGT-09',
      contact_person: 'Rakesh Tiwari, E-Waste Coordinator',
      phone: '07632245210',
      email: 'ewaste.bharweli@prithvi.org',
      service_areas: ['481102', '481001'],
      status: 'approved',
      created_at: '2026-10-26T09:30:00.000Z'
    },
    {
      id: 'auth-kamdhenu-gaushala',
      user_id: null,
      name: 'Balaghat Kamdhenu Gaushala Bio-Compost',
      category_handled: 'agri',
      org_type: 'Gaushala & Organic Composting Unit',
      org_reg_no: 'BGT-GAU-BIO-04',
      contact_person: 'Gaurav Patle, Compost Supervisor',
      phone: '07632248330',
      email: 'biocompost.balaghat@prithvi.org',
      service_areas: ['481001', '481102'],
      status: 'approved',
      created_at: '2026-10-26T10:00:00.000Z'
    }
  ];
  for (const a of authoritiesSeed) {
    if (pushUniqueById(db.authorities, a)) changed = true;
  }

  // 2. Team Leaders for all 3 schools (authentic enrolled students)
  const teamLeaders = {
    'team-a': 'Satvik Gupta',
    'team-b': 'R. Aman Singh P',
    'team-c': 'Kritika Duwadkar',
    'team-d': 'Surya Pichhode',
    'team-mvmb-a': 'Jayshri Nagpure',
    'team-mvmb-b': 'Aradhya Bisen',
    'team-mvmb-c': 'Viraj Dhuware',
    'team-mvmb-d': 'Twinkle Pardhi',
    'team-svb-a': 'Naina Lilhare',
    'team-svb-b': 'Niyti Prasad',
    'team-svb-c': 'Pratiksha Sahu',
    'team-svb-d': 'Leelima Yadav'
  };
  for (const [tid, leader] of Object.entries(teamLeaders)) {
    const t = db.teams.find(x => x && x.id === tid);
    if (t && (!t.leader_name || t.leader_name === 'To be assigned')) {
      t.leader_name = leader;
      changed = true;
    }
  }

  // 3. PM SHRI KV Balaghat (sch-001): November 2026 (Weeks 1-4 completed) + Winner + December 2026 Week 1
  const kvbNovEvals = [
    // Team A — November 2026 Champion (374 / 400)
    {
      id: 'eval-kvb-nov-w1-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'Team A – Green Guardians',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 28, score_impact: 28, score_regularity: 14, score_participation: 13, score_documentation: 9,
      total_score: 92,
      remarks: 'Planted and aerated Tulsi & Amla herbal bed saplings using reusable steel water bottles.',
      evidence_photo: '/assets/kvb/kvb-plantation-tulsi-garden.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-07T13:30:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w2-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'Team A – Green Guardians',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 28, score_impact: 29, score_regularity: 14, score_participation: 14, score_documentation: 9,
      total_score: 94,
      remarks: 'Cleared interlocking-tile courtyard & main verandah steps cleanly before assembly.',
      evidence_photo: '/assets/kvb/kvb-dust-control-courtyard.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-14T13:45:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w3-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'Team A – Green Guardians',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 29, score_impact: 29, score_regularity: 14, score_participation: 14, score_documentation: 9,
      total_score: 95,
      remarks: 'Sorted dry plastic/e-waste lots and supervised Nilkamal green bin segregation with PPE.',
      evidence_photo: '/assets/kvb/kvb-waste-bin-segregation-2.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-21T14:00:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w4-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'Team A – Green Guardians',
      week_number: 4,
      month_year: 'November 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 28, score_impact: 28, score_regularity: 14, score_participation: 14, score_documentation: 9,
      total_score: 93,
      remarks: 'Zero-burning campus perimeter audit & dry garden leaf diversion to compost pits.',
      evidence_photo: '/assets/kvb/kvb-nov2026-winner-recognition.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-28T13:30:00.000Z'
    },
    // Team B — 356 / 400
    {
      id: 'eval-kvb-nov-w1-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'Team B – Dust Busters',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 27, score_impact: 26, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 88,
      remarks: 'Swept Kaushal Vikas wing entrance ramp and cleared loose gravel dust.',
      evidence_photo: '/assets/kvb/kvb-dust-control-entrance-1.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-07T14:00:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w2-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'Team B – Dust Busters',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 27, score_impact: 27, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 89,
      remarks: 'Coordinated classroom bin emptying and segregated e-waste components cleanly.',
      evidence_photo: '/assets/kvb/kvb-ewaste-collection-bins.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-14T14:15:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w3-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'Team B – Dust Busters',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 28, score_impact: 28, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 91,
      remarks: 'Collaborated with campus sanitation staff to eliminate dry-leaf burning.',
      evidence_photo: '/assets/kvb/kvb-support-staff-recognition.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-21T14:30:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w4-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'Team B – Dust Busters',
      week_number: 4,
      month_year: 'November 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 27, score_impact: 27, score_regularity: 13, score_participation: 13, score_documentation: 8,
      total_score: 88,
      remarks: 'Watered transplanted saplings along the bicycle shed eco-planters.',
      evidence_photo: '/assets/kvb/kvb-plantation-watering.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-28T14:00:00.000Z'
    },
    // Team C — 364 / 400
    {
      id: 'eval-kvb-nov-w1-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'Team C – Waste Management',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 27, score_impact: 27, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 89,
      remarks: 'Sorted collected e-waste devices, keyboards, cables and bulbs from Special Campaign 6.',
      evidence_photo: '/assets/kvb/kvb-ewaste-sorted-hall-1.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-07T14:20:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w2-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'Team C – Waste Management',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 28, score_impact: 28, score_regularity: 14, score_participation: 13, score_documentation: 9,
      total_score: 92,
      remarks: 'Collected dry garden waste and inspected back-boundary fencing against burning.',
      evidence_photo: '/assets/kvb/kvb-waste-bin-segregation-1.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-14T14:40:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w3-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'Team C – Waste Management',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 27, score_impact: 28, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 90,
      remarks: 'Upcycled discarded paint buckets into school corridor planters and tended saplings.',
      evidence_photo: '/assets/kvb/kvb-plantation-upcycled-planter.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-21T14:50:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w4-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'Team C – Waste Management',
      week_number: 4,
      month_year: 'November 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 28, score_impact: 28, score_regularity: 14, score_participation: 14, score_documentation: 9,
      total_score: 93,
      remarks: 'Swept academic wing ramp and cleared fine leaf litter from walkway pavers.',
      evidence_photo: '/assets/kvb/kvb-dust-control-walkway.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-28T14:20:00.000Z'
    },
    // Team D — 350 / 400
    {
      id: 'eval-kvb-nov-w1-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'Team D – Smoke Prevention',
      week_number: 1,
      month_year: 'November 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 26, score_impact: 26, score_regularity: 12, score_participation: 13, score_documentation: 8,
      total_score: 85,
      remarks: 'Organized morning assembly smoke-free campus awareness pledge and patrol.',
      evidence_photo: '/assets/kvb/kvb-ewaste-campaign6-group.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-07T14:40:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w2-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'Team D – Smoke Prevention',
      week_number: 2,
      month_year: 'November 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 26, score_impact: 27, score_regularity: 13, score_participation: 13, score_documentation: 8,
      total_score: 87,
      remarks: 'Firming root beds and weeding newly planted garden shrubs near hostel lane.',
      evidence_photo: '/assets/kvb/kvb-plantation-sapling-care.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-14T15:00:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w3-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'Team D – Smoke Prevention',
      week_number: 3,
      month_year: 'November 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 27, score_impact: 27, score_regularity: 13, score_participation: 13, score_documentation: 8,
      total_score: 88,
      remarks: 'Morning sweeping of main porch corridor under PM SHRI KV signage.',
      evidence_photo: '/assets/kvb/kvb-dust-control-entrance-2.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-21T15:10:00.000Z'
    },
    {
      id: 'eval-kvb-nov-w4-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'Team D – Smoke Prevention',
      week_number: 4,
      month_year: 'November 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 27, score_impact: 28, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 90,
      remarks: 'Audited playground bins and handed over segregated electronic & dry plastic scrap.',
      evidence_photo: '/assets/kvb/kvb-ewaste-cables-chargers.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-11-28T14:40:00.000Z'
    },
    // KV Balaghat December 2026 Week 1 (ongoing this month)
    {
      id: 'eval-kvb-dec-w1-a',
      school_id: 'sch-001',
      team_id: 'team-a',
      team_name: 'Team A – Green Guardians',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 28, score_impact: 27, score_regularity: 14, score_participation: 14, score_documentation: 9,
      total_score: 92,
      remarks: 'Winter sapling care & mulching check across medicinal garden beds (Dec W1).',
      evidence_photo: '/assets/kvb/kvb-plantation-sapling-care.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-12-03T13:00:00.000Z'
    },
    {
      id: 'eval-kvb-dec-w1-b',
      school_id: 'sch-001',
      team_id: 'team-b',
      team_name: 'Team B – Dust Busters',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 27, score_impact: 27, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 89,
      remarks: 'Zero-dust courtyard & corridor sweep ahead of morning assembly (Dec W1).',
      evidence_photo: '/assets/kvb/kvb-dust-control-courtyard.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-12-03T13:15:00.000Z'
    },
    {
      id: 'eval-kvb-dec-w1-c',
      school_id: 'sch-001',
      team_id: 'team-c',
      team_name: 'Team C – Waste Management',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 27, score_impact: 28, score_regularity: 13, score_participation: 13, score_documentation: 9,
      total_score: 90,
      remarks: 'Segregated December Week 1 classroom plastic & dry waste dispatch.',
      evidence_photo: '/assets/kvb/kvb-waste-bin-segregation-2.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-12-03T13:30:00.000Z'
    },
    {
      id: 'eval-kvb-dec-w1-d',
      school_id: 'sch-001',
      team_id: 'team-d',
      team_name: 'Team D – Smoke Prevention',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 26, score_impact: 26, score_regularity: 13, score_participation: 13, score_documentation: 8,
      total_score: 86,
      remarks: 'Garden leaf diversion & smoke-free perimeter inspection (Dec W1).',
      evidence_photo: '/assets/kvb/kvb-dust-control-walkway.jpg',
      verified_by_teacher: 'PM SHRI KV Balaghat Coordinator',
      created_at: '2026-12-03T13:45:00.000Z'
    }
  ];

  // 4. MVM Balaghat (sch-002) & Sandipani Vidyalaya (sch-003): Started THIS MONTH (December 2026), NO PHOTOS!
  const otherSchoolsDecEvals = [
    // Maharishi Vidya Mandir Balaghat (sch-002) - December 2026 Week 1 only, evidence_photo: null
    {
      id: 'eval-mvmb-dec-w1-a',
      school_id: 'sch-002',
      team_id: 'team-mvmb-a',
      team_name: 'Team A – Green Guardians',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 25, score_impact: 25, score_regularity: 12, score_participation: 13, score_documentation: 7,
      total_score: 82,
      remarks: 'Class 9th Vyas Group A inaugurated campus sapling bed watering & soil mulching in Week 1.',
      evidence_photo: null,
      verified_by_teacher: 'Maharishi Vidya Mandir Coordinator',
      created_at: '2026-12-03T14:00:00.000Z'
    },
    {
      id: 'eval-mvmb-dec-w1-b',
      school_id: 'sch-002',
      team_id: 'team-mvmb-b',
      team_name: 'Team B – Dust Busters',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 24, score_impact: 24, score_regularity: 12, score_participation: 12, score_documentation: 7,
      total_score: 79,
      remarks: 'Damp classroom verandah cleaning and dust-free bench organization completed in Week 1.',
      evidence_photo: null,
      verified_by_teacher: 'Maharishi Vidya Mandir Coordinator',
      created_at: '2026-12-03T14:15:00.000Z'
    },
    {
      id: 'eval-mvmb-dec-w1-c',
      school_id: 'sch-002',
      team_id: 'team-mvmb-c',
      team_name: 'Team C – Waste Management',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 25, score_impact: 24, score_regularity: 12, score_participation: 12, score_documentation: 7,
      total_score: 80,
      remarks: 'Set up dry paper & plastic segregation bins for Class 9th Vyas corridor.',
      evidence_photo: null,
      verified_by_teacher: 'Maharishi Vidya Mandir Coordinator',
      created_at: '2026-12-03T14:30:00.000Z'
    },
    {
      id: 'eval-mvmb-dec-w1-d',
      school_id: 'sch-002',
      team_id: 'team-mvmb-d',
      team_name: 'Team D – Smoke Prevention',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 23, score_impact: 23, score_regularity: 11, score_participation: 12, score_documentation: 7,
      total_score: 76,
      remarks: 'Conducted no-burning pledge across Section Vyas and diverted dry leaves to compost corner.',
      evidence_photo: null,
      verified_by_teacher: 'Maharishi Vidya Mandir Coordinator',
      created_at: '2026-12-03T14:45:00.000Z'
    },
    // Sandipani Vidyalaya Balaghat (sch-003) - December 2026 Week 1 only, evidence_photo: null
    {
      id: 'eval-svb-dec-w1-a',
      school_id: 'sch-003',
      team_id: 'team-svb-a',
      team_name: 'Team A – Green Guardians',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 1: Plantation and Watering',
      score_completion: 26, score_impact: 25, score_regularity: 12, score_participation: 13, score_documentation: 7,
      total_score: 83,
      remarks: 'Class 11th & 12th cadets mapped Ambedkar Chowk campus tree guards and started watering schedule.',
      evidence_photo: null,
      verified_by_teacher: 'Sandipani Vidyalaya Coordinator',
      created_at: '2026-12-03T15:00:00.000Z'
    },
    {
      id: 'eval-svb-dec-w1-b',
      school_id: 'sch-003',
      team_id: 'team-svb-b',
      team_name: 'Team B – Dust Busters',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 2: Dust Control',
      score_completion: 24, score_impact: 24, score_regularity: 12, score_participation: 12, score_documentation: 7,
      total_score: 79,
      remarks: 'Maintained dust-free science block hallway and morning assembly ground perimeter.',
      evidence_photo: null,
      verified_by_teacher: 'Sandipani Vidyalaya Coordinator',
      created_at: '2026-12-03T15:15:00.000Z'
    },
    {
      id: 'eval-svb-dec-w1-c',
      school_id: 'sch-003',
      team_id: 'team-svb-c',
      team_name: 'Team C – Waste Management',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 3: Proper Garbage Disposal',
      score_completion: 26, score_impact: 26, score_regularity: 13, score_participation: 13, score_documentation: 7,
      total_score: 85,
      remarks: 'Led strong Week 1 dry/wet waste segregation drive across Senior Secondary wings.',
      evidence_photo: null,
      verified_by_teacher: 'Sandipani Vidyalaya Coordinator',
      created_at: '2026-12-03T15:30:00.000Z'
    },
    {
      id: 'eval-svb-dec-w1-d',
      school_id: 'sch-003',
      team_id: 'team-svb-d',
      team_name: 'Team D – Smoke Prevention',
      week_number: 1,
      month_year: 'December 2026',
      task_category: 'Task 4: Smoke and Burning Prevention',
      score_completion: 23, score_impact: 23, score_regularity: 11, score_participation: 12, score_documentation: 7,
      total_score: 76,
      remarks: 'Started daily boundary watch for smoke-free leaf disposal with senior student volunteers.',
      evidence_photo: null,
      verified_by_teacher: 'Sandipani Vidyalaya Coordinator',
      created_at: '2026-12-03T15:45:00.000Z'
    }
  ];

  for (const ev of [...kvbNovEvals, ...otherSchoolsDecEvals]) {
    if (pushUniqueById(db.evaluations, ev)) changed = true;
  }

  // 5. Official Monthly Winner Prize Record for KV Balaghat (November 2026) with Recognition Photo
  const novPrize = {
    id: 'prz-kvb-nov2026',
    school_id: 'sch-001',
    month_year: 'November 2026',
    winning_team_id: 'team-a',
    winning_team_name: 'Team A – Green Guardians',
    leader_name: 'Satvik Gupta',
    total_score: 374,
    prize_description: 'November 2026 Monthly Vidyalaya Environmental Championship Winner — Recognized on Stage at PM SHRI KV Balaghat',
    recognition_photo: '/assets/kvb/kvb-nov2026-winner-recognition.jpg',
    awarded_at: '2026-11-30T11:30:00.000Z'
  };
  if (pushUniqueById(db.prizes, novPrize)) changed = true;

  // 6. Authentic Student Activities (KV Balaghat Nov + Dec WITH PHOTOS; MVM & Sandipani Dec Week 1 NO PHOTOS)
  const makeAct = ({ id, stuId, teamId, week, month, task, title, desc, beforePhoto, afterPhoto, date, status, remarks, verifiedBy, xpEarned, wasteKg, wasteLabel }) => {
    const stu = getStu(stuId);
    const team = db.teams.find(t => t && t.id === (teamId || stu.team_id)) || {};
    return {
      id,
      student_id: stu.id || stuId,
      student_name: stu.full_name || 'Student Cadet',
      school_id: stu.school_id || team.school_id || 'sch-001',
      school_name: stu.school_name || 'PM SHRI KV Balaghat',
      team_id: team.id || teamId,
      team_name: team.name || stu.team_name || 'Team A',
      week,
      week_number: week,
      month_year: month,
      task_category: task,
      title,
      description: desc,
      before_photo: beforePhoto,
      after_photo: afterPhoto,
      activity_date: date,
      completion_date: date,
      status,
      points_awarded: status === 'Verified' ? (xpEarned || 25) : 0,
      waste_collected_kg: wasteKg || 0,
      waste_label: wasteLabel || '',
      teacher_remarks: remarks,
      teacher_feedback: remarks,
      verified_by: verifiedBy,
      created_at: `${date}T10:30:00.000Z`
    };
  };

  const kvbActivities = [
    makeAct({
      id: 'act-kvb-01', stuId: 'usr-kvb-001', teamId: 'team-a', week: 1, month: 'November 2026',
      task: 'Task 1: Plantation and Watering',
      title: 'Herbal Garden Tulsi & Amla Sapling Plantation',
      desc: 'Team A members weeded soil beds near the Phyllanthus emblica board, loosened topsoil, and planted/watered saplings using reusable bottles.',
      beforePhoto: '/assets/kvb/kvb-plantation-sapling-care.jpg',
      afterPhoto: '/assets/kvb/kvb-plantation-tulsi-garden.jpg',
      date: '2026-11-05', status: 'Verified',
      remarks: 'Excellent teamwork and survival follow-up in herbal garden zone.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 35
    }),
    makeAct({
      id: 'act-kvb-02', stuId: 'usr-kvb-005', teamId: 'team-a', week: 2, month: 'November 2026',
      task: 'Task 2: Dust Control',
      title: 'Main Courtyard Paver & Entrance Dust Sweep',
      desc: 'Cleared loose sand and dry leaf dust across the interlocking paver courtyard before morning assembly.',
      beforePhoto: '/assets/kvb/kvb-dust-control-courtyard.jpg',
      afterPhoto: '/assets/kvb/kvb-dust-control-entrance-1.jpg',
      date: '2026-11-12', status: 'Verified',
      remarks: 'Thorough campus dust reduction documented clearly.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-kvb-03', stuId: 'usr-kvb-003', teamId: 'team-c', week: 1, month: 'November 2026',
      task: 'Task 3: Proper Garbage Disposal',
      title: 'Special Campaign 6 — Segregated E-Waste Sorting & Tally',
      desc: 'Catalogued and separated monitors, PCBs, keyboards, remotes, chargers, old cell phones and LED tubes collected by students into dispatch bins.',
      beforePhoto: '/assets/kvb/kvb-ewaste-sorted-hall-1.jpg',
      afterPhoto: '/assets/kvb/kvb-ewaste-collection-bins.jpg',
      date: '2026-11-04', status: 'Verified',
      remarks: 'Outstanding classification across 46.5 kg of school e-waste items.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 40, wasteKg: 46.5, wasteLabel: 'E-Waste (Monitors, Mobiles, Keyboards, Cables, LEDs)'
    }),
    makeAct({
      id: 'act-kvb-04', stuId: 'usr-kvb-007', teamId: 'team-c', week: 3, month: 'November 2026',
      task: 'Task 1: Plantation and Watering',
      title: 'Upcycled Paint-Bucket Planters & Corridor Greenery',
      desc: 'Repurposed discarded metal paint tins into shaded corridor planters and transplanted young green saplings.',
      beforePhoto: '/assets/kvb/kvb-plantation-upcycled-planter.jpg',
      afterPhoto: '/assets/kvb/kvb-plantation-watering.jpg',
      date: '2026-11-19', status: 'Verified',
      remarks: 'Creative circular-reuse of metal buckets for campus plantation.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 30
    }),
    makeAct({
      id: 'act-kvb-05', stuId: 'usr-kvb-009', teamId: 'team-a', week: 3, month: 'November 2026',
      task: 'Task 3: Proper Garbage Disposal',
      title: 'PPE-Protected Green Bin Campus Waste Segregation Drive',
      desc: 'Equipped student volunteers with masks and gloves under teacher supervision to segregate biodegradable garden debris from non-biodegradable wrappers.',
      beforePhoto: '/assets/kvb/kvb-waste-bin-segregation-1.jpg',
      afterPhoto: '/assets/kvb/kvb-waste-bin-segregation-2.jpg',
      date: '2026-11-20', status: 'Verified',
      remarks: 'Model safety compliance (masks + gloves) and proper bin segregation.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 35, wasteKg: 38.0, wasteLabel: 'Dry Plastic, Paper & Segregated Litter'
    }),
    makeAct({
      id: 'act-kvb-06', stuId: 'usr-kvb-002', teamId: 'team-b', week: 1, month: 'November 2026',
      task: 'Task 2: Dust Control',
      title: 'Kaushal Vikas Ramp & Academic Verandah Clean Drive',
      desc: 'Cleared accumulated dust and pine needles along ramps and classroom steps to prevent dust inhalation during recess.',
      beforePhoto: '/assets/kvb/kvb-dust-control-entrance-1.jpg',
      afterPhoto: '/assets/kvb/kvb-dust-control-entrance-2.jpg',
      date: '2026-11-06', status: 'Verified',
      remarks: 'Visible reduction in corridor dust before afternoon classes.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-kvb-07', stuId: 'usr-kvb-006', teamId: 'team-b', week: 2, month: 'November 2026',
      task: 'Task 3: Proper Garbage Disposal',
      title: 'Electronic Peripherals & Broken Handset Lot Boxing',
      desc: 'Separated cracked HTC/Moto/Jio/Nokia handsets, Dell laptop battery, DTH set-top box, and copper power cables for safe recycler handoff.',
      beforePhoto: '/assets/kvb/kvb-ewaste-mobile-phones.jpg',
      afterPhoto: '/assets/kvb/kvb-ewaste-cables-chargers.jpg',
      date: '2026-11-13', status: 'Verified',
      remarks: 'Batteries & phones packed safely away from general waste.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 30
    }),
    makeAct({
      id: 'act-kvb-08', stuId: 'usr-kvb-010', teamId: 'team-b', week: 3, month: 'November 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'Cleanliness Support Staff Honour & Zero-Burn Coordination',
      desc: 'Recognized campus housekeeping staff with stainless steel utility boxes and aligned daily dry leaf transfer to compost trenches.',
      beforePhoto: '/assets/kvb/kvb-dust-control-walkway.jpg',
      afterPhoto: '/assets/kvb/kvb-support-staff-recognition.jpg',
      date: '2026-11-21', status: 'Verified',
      remarks: 'Heartwarming partnership with vidyalaya sanitation staff.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 30
    }),
    makeAct({
      id: 'act-kvb-09', stuId: 'usr-kvb-004', teamId: 'team-d', week: 1, month: 'November 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'E-Waste Warriors Pledge & Anti-Burning Stage Campaign',
      desc: 'Pledged zero burning of plastic/e-waste toxic scrap alongside Special Campaign 6 stage mobilization.',
      beforePhoto: '/assets/kvb/kvb-ewaste-monitors-boards.jpg',
      afterPhoto: '/assets/kvb/kvb-ewaste-campaign6-group.jpg',
      date: '2026-11-08', status: 'Verified',
      remarks: 'Strong awareness outreach across primary and secondary classes.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-kvb-10', stuId: 'usr-kvb-011', teamId: 'team-c', week: 2, month: 'November 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'Dry Garden Leaves Diversion for Composting',
      desc: 'Swept dry fallen leaves along side road & garden edges into organic compost pits rather than burning piles.',
      beforePhoto: '/assets/kvb/kvb-dust-control-walkway.jpg',
      afterPhoto: '/assets/kvb/kvb-waste-bin-segregation-1.jpg',
      date: '2026-11-25', status: 'Verified',
      remarks: '52 kg garden bio-waste diverted cleanly to Kamdhenu compost unit.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 30, wasteKg: 52.0, wasteLabel: 'Dry Garden Leaves & Organic Matter'
    }),
    makeAct({
      id: 'act-kvb-11', stuId: 'usr-kvb-026', teamId: 'team-a', week: 4, month: 'November 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'November 2026 Championship Presentation & Audit Closeout',
      desc: 'Completed final November Week 4 campus audit and received November Championship Winner certificates on PM SHRI KV Balaghat stage.',
      beforePhoto: '/assets/kvb/kvb-plantation-tulsi-garden.jpg',
      afterPhoto: '/assets/kvb/kvb-nov2026-winner-recognition.jpg',
      date: '2026-11-30', status: 'Verified',
      remarks: 'Team A crowned November 2026 Monthly Champion (374/400).',
      verifiedBy: 'PM SHRI KV Balaghat Principal & Coordinator', xpEarned: 40
    }),
    // KV Balaghat December 2026 Week 1 (ongoing)
    makeAct({
      id: 'act-kvb-12', stuId: 'usr-kvb-017', teamId: 'team-a', week: 1, month: 'December 2026',
      task: 'Task 1: Plantation and Watering',
      title: 'December Week 1 Herbal & Shade Sapling Hydration Check',
      desc: 'Morning watering and soil mulching for young garden saplings entering winter.',
      beforePhoto: '/assets/kvb/kvb-plantation-sapling-care.jpg',
      afterPhoto: '/assets/kvb/kvb-plantation-watering.jpg',
      date: '2026-12-02', status: 'Verified',
      remarks: 'Healthy sapling growth maintained into December cycle.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-kvb-13', stuId: 'usr-kvb-028', teamId: 'team-c', week: 1, month: 'December 2026',
      task: 'Task 3: Proper Garbage Disposal',
      title: 'December Week 1 Classroom Dry Plastic & Appliance Check',
      desc: 'Sorted extra electronic kettles, remotes & keyboards brought after November assembly drive.',
      beforePhoto: '/assets/kvb/kvb-ewaste-remotes-rackets.jpg',
      afterPhoto: '/assets/kvb/kvb-ewaste-keyboards-appliances.jpg',
      date: '2026-12-03', status: 'Verified',
      remarks: 'Segregated 14.5 kg dry classroom waste alongside minor electronics.',
      verifiedBy: 'PM SHRI KV Balaghat Coordinator', xpEarned: 25, wasteKg: 14.5, wasteLabel: 'Dry Plastic, Paper & Minor Appliances'
    }),
    makeAct({
      id: 'act-kvb-14', stuId: 'usr-kvb-025', teamId: 'team-d', week: 1, month: 'December 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'December Week 1 Perimeter Dry Leaf Clearance',
      desc: 'Afternoon check along compound wall ensuring all dry twigs go into green bins.',
      beforePhoto: '/assets/kvb/kvb-ewaste-sorted-hall-2.jpg',
      afterPhoto: '/assets/kvb/kvb-waste-bin-segregation-2.jpg',
      date: '2026-12-04', status: 'Submitted',
      remarks: null, verifiedBy: null, xpEarned: 15
    })
  ];

  // MVM Balaghat (sch-002) — December 2026 ONLY, NO PHOTOS
  const mvmbActivities = [
    makeAct({
      id: 'act-mvmb-01', stuId: 'usr-mvmb-vyas-01', teamId: 'team-mvmb-a', week: 1, month: 'December 2026',
      task: 'Task 1: Plantation and Watering',
      title: 'Section Vyas Courtyard Sapling Bed Inauguration',
      desc: 'Class 9th Vyas Group A prepared soil rings and watered campus border saplings as MVM Balaghat kicked off December 2026 activities.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-01', status: 'Verified',
      remarks: 'Great start by Class 9th Vyas Group A in Week 1.',
      verifiedBy: 'Maharishi Vidya Mandir Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-mvmb-02', stuId: 'usr-mvmb-vyas-12', teamId: 'team-mvmb-b', week: 1, month: 'December 2026',
      task: 'Task 2: Dust Control',
      title: '9th Vyas Classroom & Corridor Dust Reduction Drive',
      desc: 'Wiped window sills, chalk trays, and verandah corners cleanly to reduce indoor classroom dust.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-02', status: 'Verified',
      remarks: 'Clean classroom environment verified.',
      verifiedBy: 'Maharishi Vidya Mandir Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-mvmb-03', stuId: 'usr-mvmb-vyas-23', teamId: 'team-mvmb-c', week: 1, month: 'December 2026',
      task: 'Task 3: Proper Garbage Disposal',
      title: 'Dry Notebook Paper & PET Bottle Segregation Collection',
      desc: 'Collected 16.5 kg of old practical notebooks, cardboard, and clean plastic bottles from Section Vyas for municipal dry recycling.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-03', status: 'Verified',
      remarks: '16.5 kg dry waste neatly bundled for dispatch.',
      verifiedBy: 'Maharishi Vidya Mandir Coordinator', xpEarned: 30, wasteKg: 16.5, wasteLabel: 'Dry Paper, Cardboard & PET Bottles'
    }),
    makeAct({
      id: 'act-mvmb-04', stuId: 'usr-mvmb-vyas-34', teamId: 'team-mvmb-d', week: 1, month: 'December 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'Garden Leaf Diversion & Smoke-Free Pledge (Section Vyas)',
      desc: 'Gathered 19.0 kg of fallen dry garden leaves near the assembly ground and shifted them to organic compost sacks.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-03', status: 'Verified',
      remarks: '19.0 kg dry leaf biomass diverted from open burning.',
      verifiedBy: 'Maharishi Vidya Mandir Coordinator', xpEarned: 25, wasteKg: 19.0, wasteLabel: 'Dry Garden Leaves'
    }),
    makeAct({
      id: 'act-mvmb-05', stuId: 'usr-mvmb-vyas-38', teamId: 'team-mvmb-d', week: 1, month: 'December 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'Afternoon Boundary Check for Open Waste Burning',
      desc: 'Inspected west compound fence and shared zero-burning instructions with peer groups.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-04', status: 'Submitted',
      remarks: null, verifiedBy: null, xpEarned: 15
    }),
    makeAct({
      id: 'act-mvmb-06', stuId: 'usr-mvmb-vyas-02', teamId: 'team-mvmb-a', week: 1, month: 'December 2026',
      task: 'Task 1: Plantation and Watering',
      title: 'Follow-Up Morning Watering of Prayer Ground Plants',
      desc: 'Watered 12 flowering shrubs and tightened bamboo tree guards along the pathway.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-04', status: 'Submitted',
      remarks: null, verifiedBy: null, xpEarned: 15
    })
  ];

  // Sandipani Vidyalaya Balaghat (sch-003) — December 2026 ONLY, NO PHOTOS
  const svbActivities = [
    makeAct({
      id: 'act-svb-01', stuId: 'usr-svb-002', teamId: 'team-svb-a', week: 1, month: 'December 2026',
      task: 'Task 1: Plantation and Watering',
      title: 'Ambedkar Chowk Campus Sapling Audit & Watering',
      desc: 'Class 11th & 12th Group A tagged existing neem and ashoka saplings in the Ambedkar Chowk campus and completed Week 1 watering rounds.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-01', status: 'Verified',
      remarks: 'Systematic baseline audit completed by Group A.',
      verifiedBy: 'Sandipani Vidyalaya Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-svb-02', stuId: 'usr-svb-003', teamId: 'team-svb-b', week: 1, month: 'December 2026',
      task: 'Task 2: Dust Control',
      title: 'Senior Secondary Science Block & Stairs Dust Sweeping',
      desc: 'Organized morning sweeping and damp wiping across Class 11–12 corridors.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-02', status: 'Verified',
      remarks: 'Effective corridor dust control logged cleanly.',
      verifiedBy: 'Sandipani Vidyalaya Coordinator', xpEarned: 25
    }),
    makeAct({
      id: 'act-svb-03', stuId: 'usr-svb-004', teamId: 'team-svb-c', week: 1, month: 'December 2026',
      task: 'Task 3: Proper Garbage Disposal',
      title: 'Dry/Wet Segregation Bins & Packaging Collection Drive',
      desc: 'Placed labelled dry/wet bins across Class 11–12 rooms and gathered 22.5 kg of sorted stationery paper, cardboard, and plastic wrappers.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-02', status: 'Verified',
      remarks: 'Strongest Week 1 waste collection start across Ambedkar Chowk wings (22.5 kg).',
      verifiedBy: 'Sandipani Vidyalaya Coordinator', xpEarned: 35, wasteKg: 22.5, wasteLabel: 'Sorted Paper, Cardboard & Plastic Wrappers'
    }),
    makeAct({
      id: 'act-svb-04', stuId: 'usr-svb-001', teamId: 'team-svb-d', week: 1, month: 'December 2026',
      task: 'Task 4: Smoke and Burning Prevention',
      title: 'Courtyard Organic Leaf Diversion to Compost Pit',
      desc: 'Collected 24.0 kg of fallen leaves & dry courtyard grass and prevented backyard pile burning.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-03', status: 'Verified',
      remarks: '24.0 kg courtyard organic biomass sent for composting.',
      verifiedBy: 'Sandipani Vidyalaya Coordinator', xpEarned: 25, wasteKg: 24.0, wasteLabel: 'Courtyard Leaves & Organic Biomass'
    }),
    makeAct({
      id: 'act-svb-05', stuId: 'usr-svb-013', teamId: 'team-svb-c', week: 1, month: 'December 2026',
      task: 'Task 3: Proper Garbage Disposal',
      title: 'Class 12 Wing Afternoon Bin Inspection Log',
      desc: 'Audited blue dry bins in Class 12 rooms and corrected mixed wet-wrapper contamination.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-04', status: 'Submitted',
      remarks: null, verifiedBy: null, xpEarned: 15
    }),
    makeAct({
      id: 'act-svb-06', stuId: 'usr-svb-011', teamId: 'team-svb-a', week: 1, month: 'December 2026',
      task: 'Task 1: Plantation and Watering',
      title: 'Mulch Ring Maintenance Near Main Gate Garden',
      desc: 'Cleared weeds from newly watered Ashoka saplings and spread dry leaf mulch.',
      beforePhoto: null, afterPhoto: null, date: '2026-12-04', status: 'Submitted',
      remarks: null, verifiedBy: null, xpEarned: 15
    })
  ];

  const allActivities = [...kvbActivities, ...mvmbActivities, ...svbActivities];
  for (const act of allActivities) {
    if (pushUniqueById(db.student_activities, act)) {
      changed = true;
      // Credit XP & participation badges cleanly on participating students
      const stu = db.users.find(u => u && u.id === act.student_id);
      if (stu) {
        const xpAdd = act.status === 'Verified' ? (act.points_awarded || 25) : 15;
        stu.xp = (Number(stu.xp) || 10) + xpAdd;
        if (!Array.isArray(stu.badges)) stu.badges = ['New Earth Cadet'];
        if (act.school_id === 'sch-001' && act.team_id === 'team-a' && !stu.badges.includes('November 2026 Champion')) {
          stu.badges.push('November 2026 Champion');
        }
        if (act.status === 'Verified' && !stu.badges.includes('Eco Action Contributor')) {
          stu.badges.push('Eco Action Contributor');
        }
        pushUniqueById(db.xp_transactions, {
          id: `xp-${act.id}`,
          user_id: stu.id,
          request_id: null,
          xp: xpAdd,
          reason: `${act.status === 'Verified' ? 'Verified' : 'Submitted'} school mission: ${act.title}`,
          created_at: act.created_at
        });
      }
    }
  }

  // 7. Public Gallery (KV Balaghat authentic images ONLY — preserves existing gallery like "Consulting Gaushalas")
  const kvbGalleryItems = [
    {
      id: 'gal-kvb-nov2026-winner',
      title: 'November 2026 Champions Honoured at PM SHRI KV Balaghat',
      description: 'Team A – Green Guardians students proudly holding certificates and awards on the PM SHRI KV Balaghat stage alongside the Principal and Eco Coordinators.',
      category: 'Initiatives',
      image_url: '/assets/kvb/kvb-nov2026-winner-recognition.jpg',
      published: true,
      order: 1,
      created_at: '2026-11-30T12:00:00.000Z'
    },
    {
      id: 'gal-kvb-campaign6-ewaste',
      title: 'Special Campaign 6: E-Waste Warriors at KV Balaghat, Bharweli',
      description: 'Students and faculty displaying collected LCD monitors, keyboards, chargers, old handsets, and e-waste bins under Project Prithvi & Swachhata Special Campaign 6.',
      category: 'School Activities',
      image_url: '/assets/kvb/kvb-ewaste-campaign6-group.jpg',
      published: true,
      order: 2,
      created_at: '2026-11-04T10:00:00.000Z'
    },
    {
      id: 'gal-kvb-support-staff',
      title: 'Felicitating Vidyalaya Cleanliness Support Staff',
      description: 'PM SHRI KV Balaghat honouring campus sanitation helpers who work hand-in-hand with student teams for dust-free corridors and zero leaf burning.',
      category: 'Community',
      image_url: '/assets/kvb/kvb-support-staff-recognition.jpg',
      published: true,
      order: 3,
      created_at: '2026-11-28T11:00:00.000Z'
    },
    {
      id: 'gal-kvb-waste-segregation',
      title: 'PPE-Protected Campus Waste Segregation Drive',
      description: 'Students wearing masks and gloves segregating campus waste safely into green Nilkamal bins under teacher supervision.',
      category: 'School Activities',
      image_url: '/assets/kvb/kvb-waste-bin-segregation-2.jpg',
      published: true,
      order: 4,
      created_at: '2026-11-20T10:30:00.000Z'
    },
    {
      id: 'gal-kvb-tulsi-plantation',
      title: 'Tulsi & Amla Herbal Garden Plantation Care',
      description: 'KV Balaghat Green Guardians tending medicinal saplings near the Phyllanthus emblica board.',
      category: 'School Activities',
      image_url: '/assets/kvb/kvb-plantation-tulsi-garden.jpg',
      published: true,
      order: 5,
      created_at: '2026-11-05T09:45:00.000Z'
    },
    {
      id: 'gal-kvb-ewaste-sorting',
      title: '46.5 kg Sorted E-Waste Collection Hall',
      description: 'Monitors, laptops, circuit boards, old phones, electric kettles, remotes, and bulbs neatly sorted prior to authorized recycler pickup.',
      category: 'School Activities',
      image_url: '/assets/kvb/kvb-ewaste-sorted-hall-1.jpg',
      published: true,
      order: 6,
      created_at: '2026-11-04T11:30:00.000Z'
    },
    {
      id: 'gal-kvb-dust-control',
      title: 'Campus Courtyard & Verandah Dust Control Sweep',
      description: 'Dust Busters cadets sweeping interlocking paver courtyards and entrance ramps ahead of assembly.',
      category: 'School Activities',
      image_url: '/assets/kvb/kvb-dust-control-entrance-1.jpg',
      published: true,
      order: 7,
      created_at: '2026-11-12T08:45:00.000Z'
    },
    {
      id: 'gal-kvb-upcycled-planter',
      title: 'Upcycled Metal Bucket Eco-Planters',
      description: 'Students repurposing empty paint containers into campus planters for ornamental and medicinal greens.',
      category: 'Initiatives',
      image_url: '/assets/kvb/kvb-plantation-upcycled-planter.jpg',
      published: true,
      order: 8,
      created_at: '2026-11-19T12:15:00.000Z'
    }
  ];
  for (const g of kvbGalleryItems) {
    if (pushUniqueById(db.gallery, g)) changed = true;
  }

  // 8. Public Achievements & Winner Recognitions (uses KV Balaghat recognition photos)
  const kvbAchievements = [
    {
      id: 'ach-kvb-nov2026-winner',
      title: 'November 2026 Vidyalaya Championship Winner — Team A (Green Guardians)',
      issuing_org: 'PM SHRI Kendriya Vidyalaya Balaghat & Project Prithvi',
      date: '2026-11-30',
      description: 'Awarded to Team A – Green Guardians (374 / 400 pts) on the PM SHRI KV Balaghat stage after leading all 4 weekly environmental rotations in November 2026.',
      category: 'Championship Winner',
      certificate_url: '/assets/kvb/kvb-nov2026-winner-recognition.jpg',
      published: true,
      order: 1,
      created_at: '2026-11-30T12:15:00.000Z'
    },
    {
      id: 'ach-kvb-special-campaign-6',
      title: 'Special Campaign 6 — 46.5 kg School E-Waste Recovery Drive',
      issuing_org: 'PM SHRI KV Balaghat (Bharweli)',
      date: '2026-10-28',
      description: 'Student-led campus e-waste mobilization recovering LCD monitors, old phones, circuit boards, LED lamps, cables, and household appliances for authorized recycling.',
      category: 'E-Waste Recovery',
      certificate_url: '/assets/kvb/kvb-ewaste-campaign6-group.jpg',
      published: true,
      order: 2,
      created_at: '2026-10-28T11:00:00.000Z'
    },
    {
      id: 'ach-kvb-staff-honour',
      title: 'Campus Cleanliness & Zero-Burn Partnership Recognition',
      issuing_org: 'PM SHRI KV Balaghat & Balaghat Swachhata Cell',
      date: '2026-11-28',
      description: 'Stage felicitation of school sanitation support workers who partnered with student eco teams to divert 52 kg of garden leaves from open burning.',
      category: 'Community Impact',
      certificate_url: '/assets/kvb/kvb-support-staff-recognition.jpg',
      published: true,
      order: 3,
      created_at: '2026-11-28T12:00:00.000Z'
    }
  ];
  for (const ach of kvbAchievements) {
    if (pushUniqueById(db.achievements, ach)) changed = true;
  }

  // 9. Milestones Timeline
  const milestonesSeed = [
    {
      id: 'mile-kvb-campaign6',
      title: 'Special Campaign 6 E-Waste Drive at PM SHRI KV Balaghat',
      date: '2026-10-28',
      description: 'Launched campus e-waste recovery at Bharweli, gathering 46.5 kg of end-of-life monitors, phones, cables, and appliances.',
      photo_url: '/assets/kvb/kvb-ewaste-campaign6-group.jpg',
      published: true,
      created_at: '2026-10-28T10:00:00.000Z'
    },
    {
      id: 'mile-kvb-nov-launch',
      title: '4-Team Rotational Challenge Launched (November 2026)',
      date: '2026-11-02',
      description: '82 students at PM SHRI KV Balaghat began 4-week rotational drives covering Plantation, Dust Control, Waste Segregation, and Smoke Prevention.',
      photo_url: '/assets/kvb/kvb-waste-bin-segregation-1.jpg',
      published: true,
      created_at: '2026-11-02T09:00:00.000Z'
    },
    {
      id: 'mile-kvb-nov-winner',
      title: 'November 2026 Champion Team Crowned on KV Balaghat Stage',
      date: '2026-11-30',
      description: 'Team A – Green Guardians (374/400) won the maiden monthly trophy alongside recognition for school sanitation helpers.',
      photo_url: '/assets/kvb/kvb-nov2026-winner-recognition.jpg',
      published: true,
      created_at: '2026-11-30T12:30:00.000Z'
    },
    {
      id: 'mile-dec-multi-school',
      title: 'MVM Balaghat & Sandipani Vidyalaya Join December 2026 Cycle',
      date: '2026-12-01',
      description: '44 Class 9th Vyas cadets (Maharishi Vidya Mandir) and 77 Senior Secondary cadets (Sandipani Vidyalaya) launched their December Week 1 activities.',
      photo_url: '',
      published: true,
      created_at: '2026-12-01T09:00:00.000Z'
    }
  ];
  for (const m of milestonesSeed) {
    if (pushUniqueById(db.milestones, m)) changed = true;
  }

  // 10. Local Balaghat Citizens (role: 'citizen') + Authentic Waste Collection Requests (Schools + Citizens)
  const citizenHash = bcrypt.hashSync('Citizen@2026', 10);
  const existingEmails = new Set(db.users.map(u => (u.email || '').toLowerCase()));
  const existingPhones = new Set(db.users.map(u => String(u.mobile || '').replace(/\D/g, '').slice(-10)).filter(Boolean));

  const citizensSeed = [
    {
      id: 'usr-cit-bgt-01',
      role: 'citizen',
      full_name: 'Rajeshwar Tiwari',
      email: 'rajeshwar.tiwari.bgt@gmail.com',
      mobile: '9826100101',
      password_hash: citizenHash,
      address: 'Ward 11, Civil Lines, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      reward_points: 255,
      xp: 60,
      badges: ['Trusted Citizen Helper'],
      status: 'active', approval_status: 'approved', verified: true, must_change_password: false,
      created_at: '2026-11-10T09:00:00.000Z'
    },
    {
      id: 'usr-cit-bgt-02',
      role: 'citizen',
      full_name: 'Sunita Deshmukh',
      email: 'sunita.deshmukh.bgt@gmail.com',
      mobile: '9826100102',
      password_hash: citizenHash,
      address: 'Ward 7, Gondia Road, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      reward_points: 177,
      xp: 55,
      badges: ['Compost Supporter'],
      status: 'active', approval_status: 'approved', verified: true, must_change_password: false,
      created_at: '2026-11-12T10:30:00.000Z'
    },
    {
      id: 'usr-cit-bgt-03',
      role: 'citizen',
      full_name: 'Pradeep Katre',
      email: 'pradeep.katre.bgt@gmail.com',
      mobile: '9826100103',
      password_hash: citizenHash,
      address: 'Hanuman Chowk Stationery Lane, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      reward_points: 155,
      xp: 40,
      badges: ['Dry Waste Partner'],
      status: 'active', approval_status: 'approved', verified: true, must_change_password: false,
      created_at: '2026-11-15T11:00:00.000Z'
    },
    {
      id: 'usr-cit-bgt-04',
      role: 'citizen',
      full_name: 'Anjali Meshram',
      email: 'anjali.meshram.bgt@gmail.com',
      mobile: '9826100104',
      password_hash: citizenHash,
      address: 'Bharweli Bazaar Road, Balaghat',
      city: 'Balaghat',
      pincode: '481102',
      reward_points: 140,
      xp: 35,
      badges: ['Safe E-Waste Recycler'],
      status: 'active', approval_status: 'approved', verified: true, must_change_password: false,
      created_at: '2026-11-20T09:15:00.000Z'
    },
    {
      id: 'usr-cit-bgt-05',
      role: 'citizen',
      full_name: 'Mahendra Patle',
      email: 'mahendra.patle.bgt@gmail.com',
      mobile: '9826100105',
      password_hash: citizenHash,
      address: 'Chitragupt Nagar, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      reward_points: 92,
      xp: 35,
      badges: ['Green Household'],
      status: 'active', approval_status: 'approved', verified: true, must_change_password: false,
      created_at: '2026-11-24T08:45:00.000Z'
    },
    {
      id: 'usr-cit-bgt-06',
      role: 'citizen',
      full_name: 'Kavita Chouhan',
      email: 'kavita.chouhan.bgt@gmail.com',
      mobile: '9826100106',
      password_hash: citizenHash,
      address: 'Ward 18, Baihar Road, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      reward_points: 80,
      xp: 35,
      badges: ['Plastic Segregator'],
      status: 'active', approval_status: 'approved', verified: true, must_change_password: false,
      created_at: '2026-11-29T10:00:00.000Z'
    },
    {
      id: 'usr-cit-bgt-07',
      role: 'citizen',
      full_name: 'Suresh Verma',
      email: 'suresh.verma.bgt@gmail.com',
      mobile: '9826100107',
      password_hash: citizenHash,
      address: 'Moti Nagar, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      reward_points: 0,
      xp: 10,
      badges: ['New Contributor'],
      status: 'active', approval_status: 'approved', verified: true, must_change_password: false,
      created_at: '2026-12-03T16:00:00.000Z'
    }
  ];

  for (const cit of citizensSeed) {
    if (!existingEmails.has(cit.email.toLowerCase()) && !existingPhones.has(cit.mobile)) {
      if (pushUniqueById(db.users, cit)) {
        existingEmails.add(cit.email.toLowerCase());
        existingPhones.add(cit.mobile);
        changed = true;
      }
    }
  }

  // Verified & Active Waste Collection Requests (Schools + Local Balaghat Citizens)
  // Note: uses cat-non-agri, cat-agri, cat-ewaste (keeps cat-other clean for automated verification tests)
  const wasteRequestsSeed = [
    // PM SHRI KV Balaghat (sch-001) — WITH KV Photos (Total Verified: 151.0 kg)
    {
      id: 'REQ-KVB-2026-01',
      user_id: 'usr-school-kvbgt',
      user_name: 'PM SHRI KV Balaghat',
      user_mobile: '07632240001',
      school_id: 'sch-001',
      category_id: 'cat-ewaste',
      category_name: 'E-Waste',
      waste_type: 'Monitors, Old Mobile Phones, Keyboards, PCBs, LED Bulbs & Cables (Special Campaign 6)',
      estimated_qty: 45,
      unit: 'kg',
      address: 'PM SHRI KV Balaghat, Bharweli',
      city: 'Balaghat',
      pincode: '481102',
      preferred_date: '2026-11-04',
      photo_url: '/assets/kvb/kvb-ewaste-sorted-hall-1.jpg',
      description: 'Sorted school-wide Special Campaign 6 e-waste collection across all classes.',
      status: 'Verified',
      assigned_authority_id: 'auth-bharweli-ewaste',
      authority_name: 'Bharweli E-Waste & Recyclers Kendra',
      scheduled_date: '2026-11-05',
      verified_qty: 46.5,
      verified_points: 2325,
      verification_notes: 'Weighed & sealed in 3 segregated bins (monitors, phones, keyboards, bulbs, cables).',
      verification_photo: '/assets/kvb/kvb-ewaste-collection-bins.jpg',
      rejected_reason: null,
      created_at: '2026-11-04T11:00:00.000Z',
      updated_at: '2026-11-05T15:00:00.000Z'
    },
    {
      id: 'REQ-KVB-2026-02',
      user_id: 'usr-school-kvbgt',
      user_name: 'PM SHRI KV Balaghat',
      user_mobile: '07632240001',
      school_id: 'sch-001',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Segregated Classroom Paper, Cardboard & Clean Plastic Packaging',
      estimated_qty: 36,
      unit: 'kg',
      address: 'PM SHRI KV Balaghat, Bharweli',
      city: 'Balaghat',
      pincode: '481102',
      preferred_date: '2026-11-20',
      photo_url: '/assets/kvb/kvb-waste-bin-segregation-1.jpg',
      description: 'Monthly school dry waste segregation bin handoff across green Nilkamal collection bins.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-11-21',
      verified_qty: 38.0,
      verified_points: 380,
      verification_notes: 'Clean dry recyclable lot collected without wet contamination.',
      verification_photo: '/assets/kvb/kvb-waste-bin-segregation-2.jpg',
      rejected_reason: null,
      created_at: '2026-11-20T12:00:00.000Z',
      updated_at: '2026-11-21T16:00:00.000Z'
    },
    {
      id: 'REQ-KVB-2026-03',
      user_id: 'usr-school-kvbgt',
      user_name: 'PM SHRI KV Balaghat',
      user_mobile: '07632240001',
      school_id: 'sch-001',
      category_id: 'cat-agri',
      category_name: 'Agricultural Waste',
      waste_type: 'Campus Garden Fallen Leaves, Twigs & Organic Compost Biomass',
      estimated_qty: 50,
      unit: 'kg',
      address: 'PM SHRI KV Balaghat, Bharweli',
      city: 'Balaghat',
      pincode: '481102',
      preferred_date: '2026-11-25',
      photo_url: '/assets/kvb/kvb-dust-control-walkway.jpg',
      description: 'Zero-burning campus leaf sweep diverted from open piles to Gaushala compost unit.',
      status: 'Verified',
      assigned_authority_id: 'auth-kamdhenu-gaushala',
      authority_name: 'Balaghat Kamdhenu Gaushala Bio-Compost',
      scheduled_date: '2026-11-26',
      verified_qty: 52.0,
      verified_points: 416,
      verification_notes: 'Dry garden leaf mulch received cleanly for aerobic composting.',
      verification_photo: '/assets/kvb/kvb-plantation-tulsi-garden.jpg',
      rejected_reason: null,
      created_at: '2026-11-25T10:30:00.000Z',
      updated_at: '2026-11-26T14:30:00.000Z'
    },
    {
      id: 'REQ-KVB-2026-04',
      user_id: 'usr-school-kvbgt',
      user_name: 'PM SHRI KV Balaghat',
      user_mobile: '07632240001',
      school_id: 'sch-001',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'December Week 1 Sorted Classroom Plastic & Craft Scrap',
      estimated_qty: 14,
      unit: 'kg',
      address: 'PM SHRI KV Balaghat, Bharweli',
      city: 'Balaghat',
      pincode: '481102',
      preferred_date: '2026-12-03',
      photo_url: '/assets/kvb/kvb-waste-bin-segregation-2.jpg',
      description: 'First week of December 2026 segregated dry plastic and paper handoff.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-12-03',
      verified_qty: 14.5,
      verified_points: 145,
      verification_notes: 'Weighed & verified at KV Balaghat Bharweli gate.',
      verification_photo: '/assets/kvb/kvb-waste-bin-segregation-1.jpg',
      rejected_reason: null,
      created_at: '2026-12-03T09:00:00.000Z',
      updated_at: '2026-12-03T15:30:00.000Z'
    },

    // MVM Balaghat (sch-002) — December 2026 Week 1, NO PHOTOS (Total Verified: 35.5 kg)
    {
      id: 'REQ-MVMB-2026-01',
      user_id: 'usr-school-mvmb',
      user_name: 'Maharishi Vidya Mandir Balaghat',
      user_mobile: '',
      school_id: 'sch-002',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Class 9th Vyas Used Notebooks, Cardboard & Clean PET Bottles',
      estimated_qty: 16,
      unit: 'kg',
      address: 'Maharishi Vidya Mandir Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-03',
      photo_url: null,
      description: 'Week 1 December dry recyclable drive led by Class 9th Section Vyas groups.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-12-03',
      verified_qty: 16.5,
      verified_points: 165,
      verification_notes: 'Verified clean paper & plastic bundles from Section Vyas drive.',
      verification_photo: null,
      rejected_reason: null,
      created_at: '2026-12-02T14:00:00.000Z',
      updated_at: '2026-12-03T16:10:00.000Z'
    },
    {
      id: 'REQ-MVMB-2026-02',
      user_id: 'usr-school-mvmb',
      user_name: 'Maharishi Vidya Mandir Balaghat',
      user_mobile: '',
      school_id: 'sch-002',
      category_id: 'cat-agri',
      category_name: 'Agricultural Waste',
      waste_type: 'Garden Dry Leaves & Grass Clippings (Section Vyas Drive)',
      estimated_qty: 18,
      unit: 'kg',
      address: 'Maharishi Vidya Mandir Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-04',
      photo_url: null,
      description: 'Dry leaves swept from assembly ground routed away from burning.',
      status: 'Verified',
      assigned_authority_id: 'auth-kamdhenu-gaushala',
      authority_name: 'Balaghat Kamdhenu Gaushala Bio-Compost',
      scheduled_date: '2026-12-04',
      verified_qty: 19.0,
      verified_points: 152,
      verification_notes: 'Accepted cleanly for bio-composting.',
      verification_photo: null,
      rejected_reason: null,
      created_at: '2026-12-03T11:00:00.000Z',
      updated_at: '2026-12-04T11:30:00.000Z'
    },

    // Sandipani Vidyalaya Balaghat (sch-003) — December 2026 Week 1, NO PHOTOS (Total Verified: 46.5 kg)
    {
      id: 'REQ-SVB-2026-01',
      user_id: 'usr-school-svb',
      user_name: 'Sandipani Vidyalaya Balaghat',
      user_mobile: '',
      school_id: 'sch-003',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Sorted Plastic Wrappers, Cardboard Cartons & Stationery Paper',
      estimated_qty: 22,
      unit: 'kg',
      address: 'Ambedkar Chowk Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-02',
      photo_url: null,
      description: 'December Week 1 dry waste collection from Class 11 & 12 wings.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-12-03',
      verified_qty: 22.5,
      verified_points: 225,
      verification_notes: 'Verified segregated dry plastic & paper sacks at Ambedkar Chowk gate.',
      verification_photo: null,
      rejected_reason: null,
      created_at: '2026-12-02T12:00:00.000Z',
      updated_at: '2026-12-03T15:00:00.000Z'
    },
    {
      id: 'REQ-SVB-2026-02',
      user_id: 'usr-school-svb',
      user_name: 'Sandipani Vidyalaya Balaghat',
      user_mobile: '',
      school_id: 'sch-003',
      category_id: 'cat-agri',
      category_name: 'Agricultural Waste',
      waste_type: 'Courtyard Organic Leaf Biomass & Tree Trimmings',
      estimated_qty: 24,
      unit: 'kg',
      address: 'Ambedkar Chowk Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-04',
      photo_url: null,
      description: 'First week courtyard leaf clearing routed to compost unit.',
      status: 'Verified',
      assigned_authority_id: 'auth-kamdhenu-gaushala',
      authority_name: 'Balaghat Kamdhenu Gaushala Bio-Compost',
      scheduled_date: '2026-12-04',
      verified_qty: 24.0,
      verified_points: 192,
      verification_notes: 'Received clean organic leaf load for composting.',
      verification_photo: null,
      rejected_reason: null,
      created_at: '2026-12-03T13:30:00.000Z',
      updated_at: '2026-12-04T12:15:00.000Z'
    },

    // Local Balaghat Citizens — Modest, Presentable Amounts (Total Verified: 71.0 kg + 11.5 kg in progress)
    {
      id: 'REQ-CIT-2026-01',
      user_id: 'usr-cit-bgt-01',
      user_name: 'Rajeshwar Tiwari',
      user_mobile: '9826100101',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Clean Household Plastic Containers, Milk Pouches & Old Newspapers',
      estimated_qty: 9.0,
      unit: 'kg',
      address: 'Ward 11, Civil Lines, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-11-14',
      photo_url: '/assets/sample-plastic.jpg',
      description: 'One month of rinsed household dry recyclables bundled cleanly.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-11-15',
      verified_qty: 9.5,
      verified_points: 95,
      verification_notes: 'Well-sorted dry plastic and stacked newspapers.',
      verification_photo: '/assets/sample-receipt1.jpg',
      rejected_reason: null,
      created_at: '2026-11-14T09:30:00.000Z',
      updated_at: '2026-11-15T12:00:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-02',
      user_id: 'usr-cit-bgt-01',
      user_name: 'Rajeshwar Tiwari',
      user_mobile: '9826100101',
      category_id: 'cat-ewaste',
      category_name: 'E-Waste',
      waste_type: 'Defunct Mixer Motor, Extension Cord & Chargers',
      estimated_qty: 3.0,
      unit: 'kg',
      address: 'Ward 11, Civil Lines, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-02',
      photo_url: '/assets/sample-ewaste.jpg',
      description: 'Old small home kitchen electrical items & damaged cords.',
      status: 'Verified',
      assigned_authority_id: 'auth-bharweli-ewaste',
      authority_name: 'Bharweli E-Waste & Recyclers Kendra',
      scheduled_date: '2026-12-02',
      verified_qty: 3.2,
      verified_points: 160,
      verification_notes: 'Collected intact e-waste unit.',
      verification_photo: '/assets/sample-receipt2.jpg',
      rejected_reason: null,
      created_at: '2026-12-01T14:00:00.000Z',
      updated_at: '2026-12-02T17:00:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-03',
      user_id: 'usr-cit-bgt-02',
      user_name: 'Sunita Deshmukh',
      user_mobile: '9826100102',
      category_id: 'cat-agri',
      category_name: 'Agricultural Waste',
      waste_type: 'Kitchen Vegetable Peelings & Backyard Garden Leaves',
      estimated_qty: 14.0,
      unit: 'kg',
      address: 'Ward 7, Gondia Road, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-11-19',
      photo_url: '/assets/sample-agri.jpg',
      description: 'Biodegradable kitchen & courtyard organic sack without plastic mix.',
      status: 'Verified',
      assigned_authority_id: 'auth-kamdhenu-gaushala',
      authority_name: 'Balaghat Kamdhenu Gaushala Bio-Compost',
      scheduled_date: '2026-11-19',
      verified_qty: 14.0,
      verified_points: 112,
      verification_notes: '100% clean biodegradable organic batch.',
      verification_photo: '/assets/sample-receipt1.jpg',
      rejected_reason: null,
      created_at: '2026-11-18T10:15:00.000Z',
      updated_at: '2026-11-19T14:20:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-04',
      user_id: 'usr-cit-bgt-02',
      user_name: 'Sunita Deshmukh',
      user_mobile: '9826100102',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Flattened Corrugated Cartons & Rinsed PET Bottles',
      estimated_qty: 6.5,
      unit: 'kg',
      address: 'Ward 7, Gondia Road, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-03',
      photo_url: '/assets/sample-plastic.jpg',
      description: 'Household cardboard boxes & bottles stacked for pickup.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-12-03',
      verified_qty: 6.5,
      verified_points: 65,
      verification_notes: 'Verified dry weight 6.5 kg.',
      verification_photo: '/assets/sample-receipt2.jpg',
      rejected_reason: null,
      created_at: '2026-12-02T15:30:00.000Z',
      updated_at: '2026-12-03T16:40:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-05',
      user_id: 'usr-cit-bgt-03',
      user_name: 'Pradeep Katre',
      user_mobile: '9826100103',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Stationery Shop Offcut Paper & Ream Wrapping Cartons',
      estimated_qty: 15.0,
      unit: 'kg',
      address: 'Hanuman Chowk Stationery Lane, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-11-22',
      photo_url: '/assets/sample-generic.jpg',
      description: 'Clean trimmed paper offcuts and cardboard packing from local print shop.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-11-22',
      verified_qty: 15.5,
      verified_points: 155,
      verification_notes: 'Clean sorted paper/cardboard grade A.',
      verification_photo: '/assets/sample-receipt1.jpg',
      rejected_reason: null,
      created_at: '2026-11-21T11:20:00.000Z',
      updated_at: '2026-11-22T17:10:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-06',
      user_id: 'usr-cit-bgt-04',
      user_name: 'Anjali Meshram',
      user_mobile: '9826100104',
      category_id: 'cat-ewaste',
      category_name: 'E-Waste',
      waste_type: 'Old Tablet, Landline Phone & 4 Non-Working LED Bulbs',
      estimated_qty: 2.8,
      unit: 'kg',
      address: 'Bharweli Bazaar Road, Balaghat',
      city: 'Balaghat',
      pincode: '481102',
      preferred_date: '2026-11-27',
      photo_url: '/assets/sample-ewaste.jpg',
      description: 'Safely boxed household e-waste items handed over to Bharweli center.',
      status: 'Verified',
      assigned_authority_id: 'auth-bharweli-ewaste',
      authority_name: 'Bharweli E-Waste & Recyclers Kendra',
      scheduled_date: '2026-11-27',
      verified_qty: 2.8,
      verified_points: 140,
      verification_notes: 'Handset & bulbs logged for safe dismantling.',
      verification_photo: '/assets/sample-receipt2.jpg',
      rejected_reason: null,
      created_at: '2026-11-26T16:10:00.000Z',
      updated_at: '2026-11-27T14:45:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-07',
      user_id: 'usr-cit-bgt-05',
      user_name: 'Mahendra Patle',
      user_mobile: '9826100105',
      category_id: 'cat-agri',
      category_name: 'Agricultural Waste',
      waste_type: 'Home Orchard Mango & Guava Prunings + Dry Leaves',
      estimated_qty: 11.5,
      unit: 'kg',
      address: 'Chitragupt Nagar, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-11-29',
      photo_url: '/assets/sample-agri.jpg',
      description: 'Tied backyard tree trimmings diverted from burning.',
      status: 'Verified',
      assigned_authority_id: 'auth-kamdhenu-gaushala',
      authority_name: 'Balaghat Kamdhenu Gaushala Bio-Compost',
      scheduled_date: '2026-11-29',
      verified_qty: 11.5,
      verified_points: 92,
      verification_notes: 'Verified 11.5 kg clean organic waste.',
      verification_photo: '/assets/sample-receipt1.jpg',
      rejected_reason: null,
      created_at: '2026-11-28T09:50:00.000Z',
      updated_at: '2026-11-29T15:30:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-08',
      user_id: 'usr-cit-bgt-06',
      user_name: 'Kavita Chouhan',
      user_mobile: '9826100106',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Rinsed HDPE Containers, Shampoo Bottles & Magazines',
      estimated_qty: 8.0,
      unit: 'kg',
      address: 'Ward 18, Baihar Road, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-01',
      photo_url: '/assets/sample-plastic.jpg',
      description: 'Household sorted plastics & paper magazines.',
      status: 'Verified',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-12-01',
      verified_qty: 8.0,
      verified_points: 80,
      verification_notes: 'Verified clean household dry lot (8.0 kg).',
      verification_photo: '/assets/sample-receipt2.jpg',
      rejected_reason: null,
      created_at: '2026-11-30T17:00:00.000Z',
      updated_at: '2026-12-01T13:20:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-09',
      user_id: 'usr-cit-bgt-04',
      user_name: 'Anjali Meshram',
      user_mobile: '9826100104',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Sorted Plastic Bottles & Clean Tin Containers',
      estimated_qty: 5.0,
      unit: 'kg',
      address: 'Bharweli Bazaar Road, Balaghat',
      city: 'Balaghat',
      pincode: '481102',
      preferred_date: '2026-12-05',
      photo_url: '/assets/sample-metal.jpg',
      description: 'Scheduled Dec 5 doorstep pickup for sorted bottles & food-grade tins.',
      status: 'Collection Scheduled',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: '2026-12-05',
      verified_qty: null,
      verified_points: 0,
      verification_notes: 'Morning pickup route assigned for Bharweli Bazaar.',
      verification_photo: null,
      rejected_reason: null,
      created_at: '2026-12-04T08:15:00.000Z',
      updated_at: '2026-12-04T09:00:00.000Z'
    },
    {
      id: 'REQ-CIT-2026-10',
      user_id: 'usr-cit-bgt-07',
      user_name: 'Suresh Verma',
      user_mobile: '9826100107',
      category_id: 'cat-non-agri',
      category_name: 'Non-Agricultural Waste',
      waste_type: 'Clean Cardboard Cartons & Packaging Foil',
      estimated_qty: 6.5,
      unit: 'kg',
      address: 'Moti Nagar, Balaghat',
      city: 'Balaghat',
      pincode: '481001',
      preferred_date: '2026-12-06',
      photo_url: '/assets/sample-generic.jpg',
      description: 'Newly packed household cartons ready for municipal pickup.',
      status: 'Submitted',
      assigned_authority_id: 'auth-bmc-swachh',
      authority_name: 'Balaghat Municipal Corporation Swachhata Cell',
      scheduled_date: null,
      verified_qty: null,
      verified_points: 0,
      verification_notes: null,
      verification_photo: null,
      rejected_reason: null,
      created_at: '2026-12-04T09:30:00.000Z',
      updated_at: '2026-12-04T09:30:00.000Z'
    }
  ];

  for (const r of wasteRequestsSeed) {
    if (pushUniqueById(db.requests, r)) {
      changed = true;
      if (r.status === 'Verified' && r.verified_points > 0) {
        pushUniqueById(db.reward_transactions, {
          id: `rwt-${r.id}`,
          user_id: r.user_id,
          request_id: r.id,
          points: r.verified_points,
          type: 'credit',
          description: `Verified collection: ${r.verified_qty} kg ${r.category_name} (${r.waste_type})`,
          created_at: r.updated_at
        });
        // Add points onto school account too when institutional request
        if (r.school_id) {
          const schUser = db.users.find(u => u && u.id === r.user_id);
          if (schUser) {
            schUser.reward_points = (Number(schUser.reward_points) || 0) + r.verified_points;
            schUser.xp = (Number(schUser.xp) || 0) + 35;
          }
        } else {
          const isFirst = r.id === 'REQ-CIT-2026-01' || r.id === 'REQ-CIT-2026-03' || r.id === 'REQ-CIT-2026-05' || r.id === 'REQ-CIT-2026-06' || r.id === 'REQ-CIT-2026-07' || r.id === 'REQ-CIT-2026-08';
          pushUniqueById(db.xp_transactions, {
            id: `xp-${r.id}`,
            user_id: r.user_id,
            request_id: r.id,
            xp: isFirst ? 35 : 20,
            reason: isFirst
              ? 'First verified collection milestone (+30 XP) & correct categorization (+5 XP)'
              : 'Verified waste collection (+10 XP), categorization (+5 XP) & Balaghat local contributor bonus (+5 XP)',
            created_at: r.updated_at
          });
        }
      }
    }
  }

  // Sync team members_count cleanly
  const studentUsers = db.users.filter(u => u && u.role === 'student');
  for (const t of db.teams) {
    const cnt = studentUsers.filter(u => u.team_id === t.id).length;
    if (cnt > 0 && t.members_count !== cnt) {
      t.members_count = cnt;
      changed = true;
    }
  }

  db.settings.seed_dec2026_activity_wave = true;
  changed = true;

  if (!db.audit_logs.some(a => a && a.action === 'DEC2026_ACTIVITY_WAVE_SEEDED')) {
    db.audit_logs.unshift({
      id: 'aud-seed-dec2026',
      actor_id: 'system',
      actor_name: 'Project Prithvi System',
      action: 'DEC2026_ACTIVITY_WAVE_SEEDED',
      details: 'Seeded November 2026 KV Balaghat champion cycle, December 2026 MVM/Sandipani starter drives, and verified local Balaghat citizen waste pickups.',
      ip: '127.0.0.1',
      created_at: new Date().toISOString()
    });
  }

  return changed;
}

function applyDec2026PosterAndFounders(db, options = {}) {
  if (!db) return false;
  if (!options.force && db.settings && db.settings.seed_dec2026_founders_poster_wave) {
    return false;
  }
  if (!Array.isArray(db.gallery)) db.gallery = [];
  if (!db.settings) db.settings = {};

  let changed = false;
  const items = [
    {
      id: 'gal-kvb-poster-initiative',
      title: 'Project Prithvi Official Awareness & Cleanliness Drive — PM SHRI KV Balaghat',
      description: 'Students and faculty of PM SHRI Kendriya Vidyalaya Balaghat holding the Project Prithvi (प्रोजेक्ट पृथ्वी) initiative banner during campus sweeping, green pledge, and anti-dust mobilization at Bharweli.',
      category: 'Initiatives',
      image_url: '/assets/kvb/kvb-project-prithvi-poster-initiative.jpg',
      published: true,
      order: 1,
      created_at: '2026-12-04T09:00:00.000Z'
    },
    {
      id: 'gal-founders-team-mentors',
      title: 'Founders, Project Prithvi Team & Faculty Mentors — PM SHRI KV Balaghat',
      description: 'Founders and student team members standing alongside supervising faculty mentors outside the main porch of PM SHRI Kendriya Vidyalaya Balaghat, Bharweli.',
      category: 'Founders',
      image_url: '/assets/kvb/founders-team-mentors-kvb.jpg',
      published: true,
      order: 1,
      created_at: '2026-12-04T09:10:00.000Z'
    },
    {
      id: 'gal-founders-core-team',
      title: 'Project Prithvi Founders & Core Student Team',
      description: 'Co-founders and core student organizers of Project Prithvi at PM SHRI Kendriya Vidyalaya Balaghat leading platform development, school waste drives, and pollution-control coordination.',
      category: 'Founders',
      image_url: '/assets/kvb/founders-core-team-kvb.jpg',
      published: true,
      order: 2,
      created_at: '2026-12-04T09:15:00.000Z'
    }
  ];

  for (const item of items) {
    if (pushUniqueById(db.gallery, item)) changed = true;
  }

  db.settings.seed_dec2026_founders_poster_wave = true;
  changed = true;
  return changed;
}

module.exports = { applyDec2026Seed, applyDec2026PosterAndFounders };
