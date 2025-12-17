const fs = require('fs');
const p = './bookings.json';
let raw = fs.readFileSync(p, 'utf8').trim();
if (!raw) {
  fs.writeFileSync(p, '[]', 'utf8');
  console.log('Opprettet tom array i bookings.json');
  process.exit(0);
}
const data = JSON.parse(raw);
const out = Array.isArray(data) ? data : [data];
fs.writeFileSync(p, JSON.stringify(out, null, 2), 'utf8');
console.log('bookings.json er fikset til array');