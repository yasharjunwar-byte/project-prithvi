const fs = require('fs');
const path = require('path');
const assetsDir = path.join(__dirname, '..', 'public', 'assets');
if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

const samples = [
  { name: 'sample-plastic.jpg', title: 'Plastic & Dry Packaging Waste', emoji: '♻️', bg: '#064e3b', box: '#0f766e' },
  { name: 'sample-agri.jpg', title: 'Agricultural Crop Residue / Stubble', emoji: '🌾', bg: '#78350f', box: '#b45309' },
  { name: 'sample-ewaste.jpg', title: 'E-Waste & Discarded Batteries', emoji: '🔋', bg: '#1e1b4b', box: '#4338ca' },
  { name: 'sample-metal.jpg', title: 'Scrap Metal & Beverage Cans', emoji: '🥫', bg: '#334155', box: '#475569' },
  { name: 'sample-receipt1.jpg', title: 'Certified Scale Weight Slip #9021', emoji: '🧾', bg: '#134e4a', box: '#0d9488' },
  { name: 'sample-receipt2.jpg', title: 'Hazardous E-Waste Recovery Cert', emoji: '📜', bg: '#312e81', box: '#4f46e5' },
  { name: 'sample-school-plant.jpg', title: 'School Indigenous Plantation', emoji: '🌳', bg: '#14532d', box: '#15803d' },
  { name: 'sample-school-dust.jpg', title: 'Corridor Mopping & Dust Control', emoji: '🧹', bg: '#713f12', box: '#a16207' },
  { name: 'sample-school-waste.jpg', title: 'Vidyalaya 3-Bin Waste Audit', emoji: '🗑️', bg: '#1e3a8a', box: '#2563eb' },
  { name: 'sample-school-smoke.jpg', title: 'Zero Leaf Burning Surveillance', emoji: '🚫', bg: '#7f1d1d', box: '#b91c1c' }
];

samples.forEach(s => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <rect width="100%" height="100%" fill="${s.bg}"/>
  <rect x="20" y="20" width="360" height="260" rx="12" fill="${s.box}" stroke="#ffffff" stroke-width="1.5" stroke-opacity="0.3"/>
  <text x="50%" y="42%" font-family="sans-serif" font-size="48" text-anchor="middle" fill="#ffffff">${s.emoji}</text>
  <text x="50%" y="65%" font-family="sans-serif" font-size="16" font-weight="bold" text-anchor="middle" fill="#ffffff">${s.title}</text>
  <text x="50%" y="78%" font-family="sans-serif" font-size="12" text-anchor="middle" fill="#ffffff" opacity="0.8">Verified Project Prithvi Evidence</text>
</svg>`;
  fs.writeFileSync(path.join(assetsDir, s.name), svg, 'utf8');
});
console.log('Sample assets generated successfully.');
