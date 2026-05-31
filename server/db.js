const initSqlJs = require('sql.js');
const fs = require('fs');
const path = require('path');

const DB_PATH = path.join(__dirname, 'dunhuang.db');

const PIGMENTS_DATA = [
  { id: 'cinnabar', name: '朱砂', base_r: 220, base_g: 40, base_b: 30, layer: 0, photosens: 0.85, uvsens: 0.92, hydrosens: 0.30, migrrate: 0.05, saltsens: 0.25, chemical_formula: 'HgS', description: '硫化汞矿物颜料，红色，对光和紫外线敏感' },
  { id: 'malachite', name: '石绿', base_r: 40, base_g: 160, base_b: 70, layer: 1, photosens: 0.45, uvsens: 0.60, hydrosens: 0.65, migrrate: 0.10, saltsens: 0.45, chemical_formula: 'Cu2(OH)2CO3', description: '碱式碳酸铜，绿色，对湿度敏感' },
  { id: 'azurite', name: '石青', base_r: 30, base_g: 80, base_b: 190, layer: 1, photosens: 0.50, uvsens: 0.65, hydrosens: 0.70, migrrate: 0.12, saltsens: 0.50, chemical_formula: 'Cu3(OH)2(CO3)2', description: '蓝铜矿，蓝色，对湿度敏感' },
  { id: 'orpiment', name: '雄黄', base_r: 230, base_g: 190, base_b: 30, layer: 0, photosens: 0.90, uvsens: 0.95, hydrosens: 0.40, migrrate: 0.06, saltsens: 0.30, chemical_formula: 'As2S2', description: '硫化砷，黄色，对光极其敏感' },
  { id: 'white', name: '铅白', base_r: 240, base_g: 235, base_b: 220, layer: 2, photosens: 0.70, uvsens: 0.80, hydrosens: 0.85, migrrate: 0.15, saltsens: 0.70, chemical_formula: '2PbCO3·Pb(OH)2', description: '碱式碳酸铅，白色，对湿度和盐敏感' },
  { id: 'ochre', name: '赭石', base_r: 170, base_g: 100, base_b: 40, layer: 0, photosens: 0.25, uvsens: 0.35, hydrosens: 0.20, migrrate: 0.02, saltsens: 0.15, chemical_formula: 'Fe2O3·H2O', description: '氧化铁矿物，棕褐色，稳定性好' },
  { id: 'minium', name: '铅丹', base_r: 210, base_g: 80, base_b: 20, layer: 0, photosens: 0.75, uvsens: 0.85, hydrosens: 0.60, migrrate: 0.08, saltsens: 0.55, chemical_formula: 'Pb3O4', description: '四氧化三铅，红色，对光敏感' },
  { id: 'gypsum', name: '石膏底', base_r: 210, base_g: 200, base_b: 180, layer: 3, photosens: 0.10, uvsens: 0.15, hydrosens: 0.90, migrrate: 0.20, saltsens: 0.95, chemical_formula: 'CaSO4·2H2O', description: '硫酸钙，白色，地仗层，对盐极其敏感' }
];

async function getDb() {
  const SQL = await initSqlJs();
  let db;
  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }

  db.run(`
    CREATE TABLE IF NOT EXISTS environment_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      light_intensity REAL NOT NULL,
      humidity REAL NOT NULL,
      temperature REAL DEFAULT 20,
      sim_years REAL DEFAULT 0,
      created_at DATETIME DEFAULT (datetime('now','localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS fading_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      env_record_id INTEGER,
      pigment_data TEXT NOT NULL,
      metrics TEXT,
      sim_years REAL NOT NULL,
      description TEXT,
      created_at DATETIME DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (env_record_id) REFERENCES environment_records(id)
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS pigments (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      base_r INTEGER NOT NULL,
      base_g INTEGER NOT NULL,
      base_b INTEGER NOT NULL,
      layer INTEGER,
      photosens REAL,
      uvsens REAL,
      hydrosens REAL,
      migrrate REAL,
      saltsens REAL,
      chemical_formula TEXT,
      description TEXT,
      created_at DATETIME DEFAULT (datetime('now','localtime'))
    )
  `);

  db.run(`
    CREATE TABLE IF NOT EXISTS disease_predictions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      env_record_id INTEGER,
      target_years REAL NOT NULL,
      prediction_data TEXT,
      predicted_avg_deltae REAL,
      predicted_salt_level REAL,
      risk_level TEXT,
      recommendations TEXT,
      created_at DATETIME DEFAULT (datetime('now','localtime')),
      FOREIGN KEY (env_record_id) REFERENCES environment_records(id)
    )
  `);

  const pigCount = db.exec('SELECT COUNT(*) as cnt FROM pigments')[0].values[0][0];
  if (pigCount === 0) {
    PIGMENTS_DATA.forEach(p => {
      db.run(
        'INSERT OR IGNORE INTO pigments (id, name, base_r, base_g, base_b, layer, photosens, uvsens, hydrosens, migrrate, saltsens, chemical_formula, description) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
        [p.id, p.name, p.base_r, p.base_g, p.base_b, p.layer, p.photosens, p.uvsens, p.hydrosens, p.migrrate, p.saltsens, p.chemical_formula, p.description]
      );
    });
  }

  saveDb(db);
  return db;
}

function saveDb(db) {
  const data = db.export();
  const buf = Buffer.from(data);
  fs.writeFileSync(DB_PATH, buf);
}

module.exports = { getDb, saveDb, PIGMENTS_DATA };
