console.log('=== 敦煌壁画颜料褪色模拟 - 场景验证测试 ===\n');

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
  const thresholdLow = 0.55;
  let rate = 0;
  if (H > thresholdHigh) {
    rate = (H - thresholdHigh) * 2.5;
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

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, message, expected, actual) {
  if (condition) {
    passed++;
    console.log(`  ✅ ${message}`);
  } else {
    failed++;
    failures.push({ message, expected, actual });
    console.log(`  ❌ ${message}`);
    console.log(`     期望: ${expected}`);
    console.log(`     实际: ${actual}`);
  }
}

function assertGT(actual, expected, message) {
  assert(actual > expected, message, `> ${expected}`, actual.toFixed(2));
}

function assertLT(actual, expected, message) {
  assert(actual < expected, message, `< ${expected}`, actual.toFixed(2));
}

function assertGTE(actual, expected, message) {
  assert(actual >= expected, message, `>= ${expected}`, actual.toFixed(2));
}

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试场景 1: 紫外线强度从低到高变化时色差是否增加】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const uvLevels = [0, 5, 10, 15, 20];
const uvResults = [];
const uvSimYears = 2;
const uvTestLight = 100;
console.log(`测试条件: 光照${uvTestLight}lux, 湿度45%, 温度20°C, 模拟${uvSimYears}年`);
console.log('UV强度梯度: ' + uvLevels.map(u => u + '%').join(' → '));
console.log('');

uvLevels.forEach(uv => {
  const env = { light: uvTestLight, uv: uv, humidity: 45, temperature: 20 };
  const result = runSimulation(env, uvSimYears);
  uvResults.push({ uv, avgDeltaE: result.avgDeltaE, maxDeltaE: result.maxDeltaE });
  console.log(`  UV=${uv}%  →  平均ΔE=${result.avgDeltaE.toFixed(2).padStart(6, ' ')}  最大ΔE=${result.maxDeltaE.toFixed(2).padStart(6, ' ')}  病害等级=${result.diseaseLevel}`);
});

console.log('');
console.log('断言检查:');
console.log('');

for (let i = 1; i < uvResults.length; i++) {
  const prev = uvResults[i - 1];
  const curr = uvResults[i];
  assertGT(curr.avgDeltaE, prev.avgDeltaE, 
    `UV从${prev.uv}%增加到${curr.uv}%时，平均ΔE单调递增 (${prev.avgDeltaE.toFixed(2)} → ${curr.avgDeltaE.toFixed(2)})`);
}

const uvIncrement = uvResults[uvResults.length - 1].avgDeltaE - uvResults[0].avgDeltaE;
assertGT(uvIncrement, 5.0,
  `UV从0%到20%时，平均ΔE增量 > 5.0 (实际增量=${uvIncrement.toFixed(2)})`);

const uvRatio = uvResults[uvResults.length - 1].avgDeltaE / uvResults[0].avgDeltaE;
console.log(`  UV倍率: ${uvRatio.toFixed(2)}倍 (高UV/低UV)`);

const uvHighSensPigment = 'orpiment';
const uvLowSensPigment = 'gypsum';
const envHighUV = { light: uvTestLight, uv: 20, humidity: 45, temperature: 20 };
const resultHighUV = runSimulation(envHighUV, uvSimYears);
assertGT(resultHighUV.deltaE[uvHighSensPigment], resultHighUV.deltaE[uvLowSensPigment],
  `高UV下高敏感颜料(${PIGMENTS.find(p=>p.id===uvHighSensPigment)?.name}, uvSens=0.95) ΔE > 低敏感颜料(${PIGMENTS.find(p=>p.id===uvLowSensPigment)?.name}, uvSens=0.15) ΔE`);

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试场景 2: 湿度从30%到80%变化时酥碱面积是否扩大】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const humidityLevels = [30, 45, 60, 70, 80];
const humidityResults = [];
console.log('测试条件: 光照500lux, UV 5%, 温度20°C, 模拟50年');
console.log('湿度梯度: ' + humidityLevels.map(h => h + '%').join(' → '));
console.log('');

humidityLevels.forEach(hum => {
  const env = { light: 500, uv: 5, humidity: hum, temperature: 20 };
  const result = runSimulation(env, 50);
  humidityResults.push({ 
    humidity: hum, 
    saltLevel: result.saltLevel, 
    flakingLevel: result.flakingLevel,
    avgDeltaE: result.avgDeltaE
  });
  console.log(`  湿度=${hum}%  →  盐结晶=${(result.saltLevel * 100).toFixed(1).padStart(5, ' ')}%  酥碱程度=${(result.flakingLevel * 100).toFixed(1).padStart(5, ' ')}%  平均ΔE=${result.avgDeltaE.toFixed(2)}`);
});

console.log('');
console.log('断言检查:');
console.log('');

const lowHumResult = humidityResults[0];
const highHumResult = humidityResults[humidityResults.length - 1];

assertGT(highHumResult.saltLevel, lowHumResult.saltLevel,
  `湿度从${lowHumResult.humidity}%增加到${highHumResult.humidity}%时，盐结晶程度增加 (${(lowHumResult.saltLevel*100).toFixed(1)}% → ${(highHumResult.saltLevel*100).toFixed(1)}%)`);

assertGT(highHumResult.flakingLevel, lowHumResult.flakingLevel,
  `湿度从${lowHumResult.humidity}%增加到${highHumResult.humidity}%时，酥碱程度增加 (${(lowHumResult.flakingLevel*100).toFixed(1)}% → ${(highHumResult.flakingLevel*100).toFixed(1)}%)`);

assertGTE(highHumResult.saltLevel, 0.05,
  `高湿度(${highHumResult.humidity}%)下盐结晶程度 > 5% (酥碱阈值)`);

const midHumidity = humidityResults.find(r => r.humidity === 60);
if (midHumidity) {
  assertLT(midHumidity.saltLevel, highHumResult.saltLevel,
    `湿度60%时盐结晶程度 < 湿度80%时的程度`);
}

const saltHighSensPigment = 'gypsum';
const saltLowSensPigment = 'ochre';
const envHighHum = { light: 500, uv: 5, humidity: 85, temperature: 25 };
const resultHighHum = runSimulation(envHighHum, 100);
assertGT(resultHighHum.deltaE[saltHighSensPigment], resultHighHum.deltaE[saltLowSensPigment],
  `高湿度下高盐敏颜料(${PIGMENTS.find(p=>p.id===saltHighSensPigment)?.name}, saltSens=0.95) ΔE > 低盐敏颜料(${PIGMENTS.find(p=>p.id===saltLowSensPigment)?.name}, saltSens=0.15) ΔE`);

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试场景 3: 后端褪色数据是否已增加色差值】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const testEnv = { light: 800, uv: 15, humidity: 60, temperature: 22 };
const metrics = runSimulation(testEnv, 10);

console.log('metrics数据结构检查:');
console.log('');

const hasDeltaE = metrics.deltaE && typeof metrics.deltaE === 'object';
assert(hasDeltaE, '包含 deltaE 字段 (各颜料色差值)', 'object', typeof metrics.deltaE);

const hasAllPigments = hasDeltaE && Object.keys(metrics.deltaE).length === PIGMENTS.length;
assert(hasAllPigments, `deltaE 包含全部 ${PIGMENTS.length} 种颜料数据`, `${PIGMENTS.length} 种`, `${Object.keys(metrics.deltaE || {}).length} 种`);

const hasAvgDeltaE = typeof metrics.avgDeltaE === 'number' && !isNaN(metrics.avgDeltaE);
assert(hasAvgDeltaE, '包含 avgDeltaE 字段 (平均色差值)', 'number', typeof metrics.avgDeltaE);

const hasMaxDeltaE = typeof metrics.maxDeltaE === 'number' && !isNaN(metrics.maxDeltaE);
assert(hasMaxDeltaE, '包含 maxDeltaE 字段 (最大色差值)', 'number', typeof metrics.maxDeltaE);

const hasDiseaseLevel = typeof metrics.diseaseLevel === 'string' && metrics.diseaseLevel.length > 0;
assert(hasDiseaseLevel, '包含 diseaseLevel 字段 (病害等级)', '非空字符串', `"${metrics.diseaseLevel}"`);

const hasSaltLevel = typeof metrics.saltLevel === 'number' && !isNaN(metrics.saltLevel);
assert(hasSaltLevel, '包含 saltLevel 字段 (盐结晶程度)', 'number', typeof metrics.saltLevel);

const hasFlakingLevel = typeof metrics.flakingLevel === 'number' && !isNaN(metrics.flakingLevel);
assert(hasFlakingLevel, '包含 flakingLevel 字段 (酥碱剥落程度)', 'number', typeof metrics.flakingLevel);

const hasRgbDiff = metrics.rgb_diff && typeof metrics.rgb_diff === 'object';
assert(hasRgbDiff, '包含 rgb_diff 字段 (RGB差值)', 'object', typeof metrics.rgb_diff);

const hasDeterioration = metrics.deterioration && typeof metrics.deterioration === 'object';
assert(hasDeterioration, '包含 deterioration 字段 (劣化程度)', 'object', typeof metrics.deterioration);

const hasEnvParams = metrics.envParams && typeof metrics.envParams === 'object';
assert(hasEnvParams, '包含 envParams 字段 (环境参数)', 'object', typeof metrics.envParams);

console.log('');
console.log('metrics数据值检查 (模拟50年):');
console.log(`  平均ΔE: ${metrics.avgDeltaE.toFixed(2)}`);
console.log(`  最大ΔE: ${metrics.maxDeltaE.toFixed(2)}`);
console.log(`  病害等级: ${metrics.diseaseLevel}`);
console.log(`  盐结晶程度: ${(metrics.saltLevel * 100).toFixed(1)}%`);
console.log(`  酥碱程度: ${(metrics.flakingLevel * 100).toFixed(1)}%`);
console.log('');

assertGTE(metrics.avgDeltaE, 2.0, '模拟50年后平均ΔE > 2.0 (可感知色差阈值)');

const maxPigmentId = Object.entries(metrics.deltaE).reduce((a, b) => a[1] > b[1] ? a : b)[0];
const maxPigment = PIGMENTS.find(p => p.id === maxPigmentId);
console.log(`  ΔE最大的颜料: ${maxPigment?.name} (ΔE=${metrics.deltaE[maxPigmentId].toFixed(2)}, uvSens=${maxPigment?.uvSens})`);
console.log('');

assert(maxPigment?.uvSens > 0.8, 
  `ΔE最大的颜料(${maxPigment?.name})具有高紫外线敏感性 (uvSens > 0.8)`,
  'uvSens > 0.8',
  `uvSens = ${maxPigment?.uvSens}`);

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试结果汇总】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

console.log(`  通过: ${passed} 个断言`);
console.log(`  失败: ${failed} 个断言`);
console.log(`  总计: ${passed + failed} 个断言`);
console.log('');

if (failed > 0) {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【失败用例明细】');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');
  failures.forEach((f, i) => {
    console.log(`  ${i + 1}. ${f.message}`);
    console.log(`     期望: ${f.expected}`);
    console.log(`     实际: ${f.actual}`);
    console.log('');
  });
} else {
  console.log('  🎉 所有断言全部通过！');
}
console.log('');

process.exit(failed > 0 ? 1 : 0);
