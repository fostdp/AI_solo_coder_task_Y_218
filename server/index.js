const express = require('express');
const path = require('path');
const { getDb, saveDb, PIGMENTS_DATA } = require('./db');

const app = express();
const PORT = 3002;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

function predictDeterioration(env, targetYears) {
  const { light, uv, humidity, temperature } = env;
  const L = light / 1000;
  const UV = uv / 100;
  const H = humidity / 100;
  const arrhenius = Math.exp(-0.5 * (1 / (temperature + 273) - 1 / 293) * 6000);

  const predictions = {};
  let totalDeltaE = 0;
  let maxRisk = 0;

  PIGMENTS_DATA.forEach(p => {
    const k_photo = p.photosens * L * arrhenius * 2.5;
    const k_uv = p.uvsens * UV * L * arrhenius * 8.0;
    const k_hydro = p.hydrosens * H * arrhenius * 1.5;
    const k_salt = p.saltsens * H * arrhenius * 2.0;

    const totalRate = (k_photo + k_uv + k_hydro + k_salt) * targetYears;
    const predictedDeltaE = Math.min(120, totalRate * 15);

    predictions[p.id] = {
      name: p.name,
      predictedDeltaE: predictedDeltaE,
      riskLevel: predictedDeltaE < 5 ? '低' : predictedDeltaE < 15 ? '中' : predictedDeltaE < 30 ? '高' : '极高',
      sensitivity: {
        light: p.photosens,
        uv: p.uvsens,
        humidity: p.hydrosens,
        salt: p.saltsens
      }
    };

    totalDeltaE += predictedDeltaE;
    maxRisk = Math.max(maxRisk, predictedDeltaE);
  });

  const avgDeltaE = totalDeltaE / PIGMENTS_DATA.length;
  const saltLevel = humidity > 75 ? Math.min(1, (humidity - 75) / 25 * targetYears / 50) : 0;

  let overallRisk = '低风险';
  let overallRiskColor = '#27ae60';
  if (avgDeltaE > 30) {
    overallRisk = '极高风险';
    overallRiskColor = '#c0392b';
  } else if (avgDeltaE > 20) {
    overallRisk = '高风险';
    overallRiskColor = '#e74c3c';
  } else if (avgDeltaE > 10) {
    overallRisk = '中风险';
    overallRiskColor = '#f39c12';
  }

  const recommendations = [];
  if (uv > 8) {
    recommendations.push({ priority: 'high', text: '紫外线强度过高，建议增加紫外线过滤装置' });
  }
  if (light > 600) {
    recommendations.push({ priority: 'high', text: '光照强度过高，建议调整照明系统至500lux以下' });
  }
  if (humidity > 70) {
    recommendations.push({ priority: 'high', text: '湿度过高，建议开启除湿设备，保持湿度在60%以下' });
  }
  if (humidity < 40) {
    recommendations.push({ priority: 'medium', text: '湿度偏低，可适当增加环境湿度至45-55%' });
  }
  if (temperature > 28) {
    recommendations.push({ priority: 'medium', text: '温度偏高，建议控制在20-25°C范围内' });
  }
  if (recommendations.length === 0) {
    recommendations.push({ priority: 'low', text: '当前环境参数适宜，请继续保持' });
  }

  return {
    targetYears,
    environment: env,
    predictions,
    summary: {
      avgDeltaE,
      maxDeltaE: maxRisk,
      saltLevel,
      overallRisk,
      overallRiskColor
    },
    recommendations
  };
}

app.get('/api/environment', async (req, res) => {
  try {
    const db = await getDb();
    const rows = db.exec('SELECT * FROM environment_records ORDER BY id DESC LIMIT 100');
    db.close();
    if (rows.length === 0) {
      return res.json([]);
    }
    const cols = rows[0].columns;
    const data = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => obj[c] = row[i]);
      return obj;
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/environment', async (req, res) => {
  try {
    const { light_intensity, humidity, temperature, sim_years } = req.body;
    const db = await getDb();
    db.run(
      'INSERT INTO environment_records (light_intensity, humidity, temperature, sim_years) VALUES (?, ?, ?, ?)',
      [light_intensity, humidity, temperature || 20, sim_years || 0]
    );
    const result = db.exec('SELECT last_insert_rowid() as id');
    saveDb(db);
    db.close();
    res.json({ id: result[0].values[0][0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/pigments', async (req, res) => {
  try {
    const db = await getDb();
    const rows = db.exec('SELECT * FROM pigments ORDER BY layer, id');
    db.close();
    if (rows.length === 0) {
      return res.json([]);
    }
    const cols = rows[0].columns;
    const data = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => obj[c] = row[i]);
      return obj;
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/pigments/:id', async (req, res) => {
  try {
    const db = await getDb();
    const rows = db.exec('SELECT * FROM pigments WHERE id = ?', [req.params.id]);
    db.close();
    if (rows.length === 0 || rows[0].values.length === 0) {
      return res.status(404).json({ error: '颜料不存在' });
    }
    const cols = rows[0].columns;
    const obj = {};
    cols.forEach((c, i) => obj[c] = rows[0].values[0][i]);
    res.json(obj);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/predict', (req, res) => {
  try {
    const { light, uv, humidity, temperature, target_years } = req.body;
    const env = {
      light: light || 500,
      uv: uv || 5,
      humidity: humidity || 50,
      temperature: temperature || 20
    };
    const targetYears = target_years || 50;

    const prediction = predictDeterioration(env, targetYears);
    res.json(prediction);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/predictions', async (req, res) => {
  try {
    const { env_record_id, target_years, prediction_data, predicted_avg_deltae, predicted_salt_level, risk_level, recommendations } = req.body;
    const db = await getDb();
    db.run(
      'INSERT INTO disease_predictions (env_record_id, target_years, prediction_data, predicted_avg_deltae, predicted_salt_level, risk_level, recommendations) VALUES (?, ?, ?, ?, ?, ?, ?)',
      [
        env_record_id || null,
        target_years,
        prediction_data ? JSON.stringify(prediction_data) : null,
        predicted_avg_deltae,
        predicted_salt_level || 0,
        risk_level || '',
        recommendations ? JSON.stringify(recommendations) : null
      ]
    );
    const result = db.exec('SELECT last_insert_rowid() as id');
    saveDb(db);
    db.close();
    res.json({ id: result[0].values[0][0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/predictions', async (req, res) => {
  try {
    const db = await getDb();
    const rows = db.exec('SELECT * FROM disease_predictions ORDER BY id DESC LIMIT 20');
    db.close();
    if (rows.length === 0) {
      return res.json([]);
    }
    const cols = rows[0].columns;
    const data = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => obj[c] = row[i]);
      return obj;
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/snapshots', async (req, res) => {
  try {
    const db = await getDb();
    const rows = db.exec('SELECT * FROM fading_snapshots ORDER BY id DESC LIMIT 50');
    db.close();
    if (rows.length === 0) {
      return res.json([]);
    }
    const cols = rows[0].columns;
    const data = rows[0].values.map(row => {
      const obj = {};
      cols.forEach((c, i) => obj[c] = row[i]);
      return obj;
    });
    res.json(data);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.post('/api/snapshots', async (req, res) => {
  try {
    const { env_record_id, pigment_data, metrics, sim_years, description } = req.body;
    const db = await getDb();
    db.run(
      'INSERT INTO fading_snapshots (env_record_id, pigment_data, metrics, sim_years, description) VALUES (?, ?, ?, ?, ?)',
      [env_record_id || null, JSON.stringify(pigment_data), metrics ? JSON.stringify(metrics) : null, sim_years, description || '']
    );
    const result = db.exec('SELECT last_insert_rowid() as id');
    saveDb(db);
    db.close();
    res.json({ id: result[0].values[0][0] });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/snapshots/:id', async (req, res) => {
  try {
    const db = await getDb();
    const rows = db.exec('SELECT * FROM fading_snapshots WHERE id = ?', [req.params.id]);
    db.close();
    if (rows.length === 0 || rows[0].values.length === 0) {
      return res.status(404).json({ error: 'Not found' });
    }
    const cols = rows[0].columns;
    const obj = {};
    cols.forEach((c, i) => obj[c] = rows[0].values[0][i]);
    res.json(obj);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.delete('/api/snapshots/:id', async (req, res) => {
  try {
    const db = await getDb();
    db.run('DELETE FROM fading_snapshots WHERE id = ?', [req.params.id]);
    saveDb(db);
    db.close();
    res.json({ success: true });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.get('/api/stats', async (req, res) => {
  try {
    const db = await getDb();
    const envRows = db.exec('SELECT COUNT(*) as cnt FROM environment_records');
    const snapRows = db.exec('SELECT COUNT(*) as cnt FROM fading_snapshots');
    const predRows = db.exec('SELECT COUNT(*) as cnt FROM disease_predictions');
    const pigRows = db.exec('SELECT COUNT(*) as cnt FROM pigments');
    db.close();

    res.json({
      environment_records: envRows[0].values[0][0],
      snapshots: snapRows[0].values[0][0],
      predictions: predRows[0].values[0][0],
      pigments: pigRows[0].values[0][0]
    });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
});

app.listen(PORT, () => {
  console.log(`敦煌壁画颜料褪色模拟服务运行于 http://localhost:${PORT}`);
});
