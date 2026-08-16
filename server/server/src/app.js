const path = require('path');
const fs = require('fs');

const candidates = [
  path.join(__dirname, '../../dist/app.js'),
  path.join(__dirname, '../../../dist/app.js'),
  path.join(process.cwd(), 'dist/app.js'),
  path.join(process.cwd(), 'server/dist/app.js')
];

let loaded = false;
for (const p of candidates) {
  if (fs.existsSync(p)) {
    require(p);
    loaded = true;
    break;
  }
}

if (!loaded) {
  require('../../dist/app.js');
}
