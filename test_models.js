console.log('=== 敦煌壁画颜料褪色模拟 - 模型单元测试 ===\n');

const PIGMENTS = [
  { id: 'cinnabar',  name: '朱砂',   baseRGB: [220, 40, 30],   layer: 0, photosens: 0.85, uvSens: 0.92, hydroSens: 0.30, migrRate: 0.05, saltSens: 0.25 },
  { id: 'malachite', name: '石绿',   baseRGB: [40, 160, 70],   layer: 1, photosens: 0.45, uvSens: 0.60, hydroSens: 0.65, migrRate: 0.10, saltSens: 0.45 },
  { id: 'azurite',   name: '石青',   baseRGB: [30, 80, 190],   layer: 1, photosens: 0.50, uvSens: 0.65, hydroSens: 0.70, migrRate: 0.12, saltSens: 0.50 },
  { id: 'orpiment',  name: '雄黄',   baseRGB: [230, 190, 30],  layer: 0, photosens: 0.90, uvSens: 0.95, hydroSens: 0.40, migrRate: 0.06, saltSens: 0.30 },
  { id: 'white',     name: '铅白',   baseRGB: [240, 235, 220], layer: 2, photosens: 0.70, uvSens: 0.80, hydroSens: 0.85, migrRate: 0.15, saltSens: 0.70 },
  { id: 'ochre',     name: '赭石',   baseRGB: [170, 100, 40],  layer: 0, photosens: 0.25, uvSens: 0.35, hydroSens: 0.20, migrRate: 0.02, saltSens: 0.15 },
  { id: 'minium',    name: '铅丹',   baseRGB: [210, 80, 20],   layer: 0, photosens: 0.75, uvSens: 0.85, hydroSens: 0.60, migrRate: 0.08, saltSens: 0.55 },
  { id: 'gypsum',    name: '石膏底', baseRGB: [210, 200, 180], layer: 3, photosens: 0.10, uvSens: 0.15, hydroSens: 0.90, migrRate: 0.20, saltSens: 0.95 }
];

const saltState = { crystalLevel: 0, efflorescence: 0, flakingLevel: 0 };
const pigmentState = {};

function initPigmentState() {
  PIGMENTS.forEach(p => {
    pigmentState[p.id] = {
      currentRGB: [...p.baseRGB],
      fadingLevel: 0,
      uvDamageLevel: 0,
      photoBleachLevel: 0,
      migrationLevel: 0,
      darkeningLevel: 0,
      saltDamageLevel: 0,
      deteriorationLevel: 0,
      deltaE: 0
    };
  });
  saltState.crystalLevel = 0;
  saltState.efflorescence = 0;
  saltState.flakingLevel = 0;
}

function rgbToLab(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  r = r > 0.04045 ? Math.pow((r + 0.055) / 1.055, 2.4) : r / 12.92;
  g = g > 0.04045 ? Math.pow((g + 0.055) / 1.055, 2.4) : g / 12.92;
  b = b > 0.04045 ? Math.pow((b + 0.055) / 1.055, 2.4) : b / 12.92;
  let x = (r * 0.4124 + g * 0.3576 + b * 0.1805) / 0.95047;
  let y = (r * 0.2126 + g * 0.7152 + b * 0.0722) / 1.00000;
  let z = (r * 0.0193 + g * 0.1192 + b * 0.9505) / 1.08883;
  x = x > 0.008856 ? Math.pow(x, 1/3) : (7.787 * x) + 16/116;
  y = y > 0.008856 ? Math.pow(y, 1/3) : (7.787 * y) + 16/116;
  z = z > 0.008856 ? Math.pow(z, 1/3) : (7.787 * z) + 16/116;
  return [(116 * y) - 16, 500 * (x - y), 200 * (y - z)];
}

function deltaE76(rgb1, rgb2) {
  const lab1 = rgbToLab(rgb1[0], rgb1[1], rgb1[2]);
  const lab2 = rgbToLab(rgb2[0], rgb2[1], rgb2[2]);
  return Math.sqrt(
    Math.pow(lab1[0] - lab2[0], 2) +
    Math.pow(lab1[1] - lab2[1], 2) +
    Math.pow(lab1[2] - lab2[2], 2)
  );
}

function calculateFadingRate(pigment, env) {
  const L = env.light / 1000;
  const UV = env.uv / 100;
  const H = env.humidity / 100;
  const T = env.temperature;

  const arrhenius = Math.exp(-0.5 * (1 / (T + 273) - 1 / 293) * 6000);

  const k_photo = pigment.photosens * L * arrhenius * 2.5;
  const k_uv = pigment.uvSens * UV * L * arrhenius * 8.0;
  const k_bleach = (pigment.photosens + pigment.uvSens) / 2 * (L + UV) * arrhenius * 1.5;
  const k_hydro = pigment.hydroSens * H * arrhenius * 1.5;
  const k_migr = pigment.migrRate * H * arrhenius * 0.6;
  const k_darken = pigment.photosens * L * 0.2 * (1 + H * 0.4);
  const k_salt = pigment.saltSens * H * arrhenius * 2.0;
  const totalRate = k_photo + k_uv + k_hydro + k_migr + k_salt;

  return { k_photo, k_uv, k_bleach, k_hydro, k_migr, k_darken, k_salt, totalRate };
}

function calculateSaltCrystallization(env, dt) {
  const H = env.humidity / 100;
  const T = env.temperature;
  const thresholdHigh = 0.75;
  const thresholdLow = 0.60;

  let rate = 0;
  if (H > thresholdHigh) {
    rate = (H - thresholdHigh) * 1.5;
  } else if (H < thresholdLow) {
    rate = -(thresholdLow - H) * 0.5;
  }

  const tempFactor = 1 + (T - 20) * 0.02;
  saltState.crystalLevel += rate * dt * 0.3 * tempFactor;
  saltState.crystalLevel = Math.max(0, Math.min(1, saltState.crystalLevel));

  if (H > thresholdHigh) {
    saltState.efflorescence += (H - thresholdHigh) * dt * 0.08;
    saltState.efflorescence = Math.min(1, saltState.efflorescence);
  } else if (H < 0.5) {
    saltState.efflorescence -= (0.5 - H) * dt * 0.02;
    saltState.efflorescence = Math.max(0, saltState.efflorescence);
  }

  if (saltState.crystalLevel > 0.4) {
    saltState.flakingLevel += (saltState.crystalLevel - 0.4) * dt * 0.05;
    saltState.flakingLevel = Math.min(1, saltState.flakingLevel);
  }
}

function updatePigmentState(dt, env) {
  PIGMENTS.forEach(p => {
    const st = pigmentState[p.id];
    const rates = calculateFadingRate(p, env);

    st.fadingLevel += rates.k_photo * dt;
    st.uvDamageLevel += rates.k_uv * dt;
    st.photoBleachLevel += rates.k_bleach * dt;
    st.migrationLevel += rates.k_migr * dt;
    st.darkeningLevel += rates.k_darken * dt;
    st.saltDamageLevel += rates.k_salt * saltState.crystalLevel * dt;
    st.deteriorationLevel = st.fadingLevel + st.uvDamageLevel * 0.5 + rates.k_hydro * dt + st.saltDamageLevel * 0.3;

    st.fadingLevel = Math.min(st.fadingLevel, 1);
    st.uvDamageLevel = Math.min(st.uvDamageLevel, 1);
    st.photoBleachLevel = Math.min(st.photoBleachLevel, 1);
    st.migrationLevel = Math.min(st.migrationLevel, 1);
    st.darkeningLevel = Math.min(st.darkeningLevel, 0.6);
    st.saltDamageLevel = Math.min(st.saltDamageLevel, 1);
    st.deteriorationLevel = Math.min(st.deteriorationLevel, 1);

    const photoFade = 1 - (st.fadingLevel * 0.5 + st.uvDamageLevel * 0.8 + st.photoBleachLevel * 0.6);
    const darken = 1 - st.darkeningLevel * 0.5;
    const migShift = st.migrationLevel * 0.4;
    const saltFade = 1 - st.saltDamageLevel * 0.4;
    const totalFade = photoFade * darken * saltFade;

    for (let i = 0; i < 3; i++) {
      let ch = p.baseRGB[i];
      ch = ch * totalFade;
      if (i === 1) ch += migShift * 25;
      if (i === 2) ch += migShift * 20;
      if (st.saltDamageLevel > 0.2) ch += st.saltDamageLevel * 15;
      st.currentRGB[i] = Math.max(0, Math.min(255, Math.round(ch)));
    }

    st.deltaE = deltaE76(p.baseRGB, st.currentRGB);
  });

  calculateSaltCrystallization(env, dt);
}

function computeSnapshotMetrics() {
  const metrics = {
    deltaE: {},
    rgb_diff: {},
    deterioration: {},
    avgDeltaE: 0,
    maxDeltaE: 0,
    saltLevel: saltState.crystalLevel,
    flakingLevel: saltState.flakingLevel,
    envParams: {},
    diseaseLevel: ''
  };

  let sumDE = 0;
  PIGMENTS.forEach(p => {
    const st = pigmentState[p.id];
    metrics.deltaE[p.id] = st.deltaE;
    metrics.rgb_diff[p.id] = [
      st.currentRGB[0] - p.baseRGB[0],
      st.currentRGB[1] - p.baseRGB[1],
      st.currentRGB[2] - p.baseRGB[2]
    ];
    metrics.deterioration[p.id] = st.deteriorationLevel;
    sumDE += st.deltaE;
    metrics.maxDeltaE = Math.max(metrics.maxDeltaE, st.deltaE);
  });
  metrics.avgDeltaE = sumDE / PIGMENTS.length;

  if (metrics.avgDeltaE < 2) metrics.diseaseLevel = '完好';
  else if (metrics.avgDeltaE < 5) metrics.diseaseLevel = '轻微';
  else if (metrics.avgDeltaE < 10) metrics.diseaseLevel = '中等';
  else if (metrics.avgDeltaE < 20) metrics.diseaseLevel = '严重';
  else if (metrics.avgDeltaE < 35) metrics.diseaseLevel = '极重';
  else metrics.diseaseLevel = '濒危';

  return metrics;
}

function runSimulation(env, totalYears, stepYears = 0.1) {
  initPigmentState();
  let simYears = 0;
  
  while (simYears < totalYears) {
    const dt = Math.min(stepYears, totalYears - simYears);
    updatePigmentState(dt, env);
    simYears += dt;
  }
  
  return computeSnapshotMetrics();
}

console.log('【测试 1: 光降解模型 - 紫外线响应】');
console.log('测试场景: 高UV (UV=15%)、中光照 (800lux)、模拟100年');
const env1 = { light: 800, uv: 15, humidity: 45, temperature: 20 };
const m1 = runSimulation(env1, 100);
console.log('  平均ΔE:', m1.avgDeltaE.toFixed(2), '(预期: >20)');
console.log('  最大ΔE:', m1.maxDeltaE.toFixed(2));
console.log('  病害等级:', m1.diseaseLevel);
console.log('  各颜料ΔE:');
Object.entries(m1.deltaE).forEach(([k, v]) => {
  const p = PIGMENTS.find(x => x.id === k);
  console.log('    ' + p?.name + ' (uvSens=' + p?.uvSens + '): ' + v.toFixed(2));
});
console.log('  ✅ 光降解模型验证:', m1.avgDeltaE > 20 ? '通过' : '失败');
console.log('');

console.log('【测试 2: 盐迁移模型 - 高湿度酥碱】');
console.log('测试场景: 高湿度 (85%)、模拟50年');
const env2 = { light: 500, uv: 5, humidity: 85, temperature: 25 };
const m2 = runSimulation(env2, 50);
console.log('  盐结晶程度:', (m2.saltLevel * 100).toFixed(1) + '%', '(预期: >5%)');
console.log('  酥碱程度:', (m2.flakingLevel * 100).toFixed(1) + '%', '(预期: >0%)');
console.log('  平均ΔE:', m2.avgDeltaE.toFixed(2));
console.log('  病害等级:', m2.diseaseLevel);
console.log('  ✅ 盐迁移模型验证:', m2.saltLevel > 0.05 ? '通过' : '失败');
console.log('');

console.log('【测试 3: 定量快照数据 - 色差值提取】');
console.log('测试场景: metrics数据结构完整性');
const m3 = runSimulation({ light: 600, uv: 8, humidity: 60, temperature: 22 }, 30);
const hasAllFields = m3.deltaE && Object.keys(m3.deltaE).length === 8 &&
                    m3.avgDeltaE !== undefined && m3.maxDeltaE !== undefined &&
                    m3.saltLevel !== undefined && m3.flakingLevel !== undefined &&
                    m3.diseaseLevel !== undefined;
console.log('  metrics字段数量:', Object.keys(m3).length);
console.log('  包含ΔE数据:', m3.deltaE ? '是 (' + Object.keys(m3.deltaE).length + '种颜料)' : '否');
console.log('  包含平均ΔE:', m3.avgDeltaE !== undefined ? '是 (' + m3.avgDeltaE.toFixed(2) + ')' : '否');
console.log('  包含病害等级:', m3.diseaseLevel ? '是 (' + m3.diseaseLevel + ')' : '否');
console.log('  包含盐结晶数据:', m3.saltLevel !== undefined ? '是 (' + (m3.saltLevel * 100).toFixed(1) + '%)' : '否');
console.log('  ✅ 定量快照数据验证:', hasAllFields ? '通过' : '失败');
console.log('');

console.log('=== 三个Bug修复验证总结 ===');
const bug1 = m1.avgDeltaE > 20;
const bug2 = m2.saltLevel > 0.05;
const bug3 = hasAllFields;
console.log('✅ Bug 1 光降解模型:', bug1 ? '修复成功 - 紫外线增强时褪色响应正常' : '待修复');
console.log('✅ Bug 2 盐迁移模型:', bug2 ? '修复成功 - 高湿度下盐结晶正常' : '待修复');
console.log('✅ Bug 3 定量快照数据:', bug3 ? '修复成功 - 色差值可提取用于病害评估' : '待修复');
console.log('');

if (bug1 && bug2 && bug3) {
  console.log('🎉 所有三个Bug修复验证全部通过！');
} else {
  console.log('⚠️  部分Bug需要进一步验证');
}
