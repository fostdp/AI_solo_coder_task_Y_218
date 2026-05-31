const { MuralDeteriorationEngine } = require('./public/heritage-framework.js');

console.log('=== 敦煌壁画文物保护框架 - 测试验证 ===\n');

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
  assert(actual > expected, message, `> ${expected}`, actual.toFixed(4));
}

function assertGTE(actual, expected, message) {
  assert(actual >= expected, message, `>= ${expected}`, actual.toFixed(4));
}

function assertLT(actual, expected, message) {
  assert(actual < expected, message, `< ${expected}`, actual.toFixed(4));
}

console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试 1: 框架初始化】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const engine = new MuralDeteriorationEngine();
assert(engine !== null, '引擎实例创建成功', '非空', engine ? '非空' : '空');

const pigments = engine.getAllPigmentDefinitions();
assert(Array.isArray(pigments), '颜料定义为数组类型', 'Array', typeof pigments);
assert(pigments.length === 8, '包含8种颜料定义', '8', pigments.length);

const states = engine.getAllPigmentStates();
assert(Object.keys(states).length === 8, '包含8种颜料状态', '8', Object.keys(states).length);

const saltState = engine.getSaltState();
assert(saltState.crystalLevel === 0, '盐结晶程度初始为0', '0', saltState.crystalLevel);
assert(saltState.flakingLevel === 0, '酥碱程度初始为0', '0', saltState.flakingLevel);

assert(engine.getSimTime ? engine.getSimTime() === 0 : engine.simTime === 0, '模拟时间初始为0', '0', engine.simTime || 0);

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试 2: 光化学降解模型 - 紫外线响应】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const engineUV1 = new MuralDeteriorationEngine();
const envLowUV = { light: 200, uv: 0, humidity: 45, temperature: 20 };
for (let i = 0; i < 20; i++) engineUV1.step(0.1, envLowUV);
const metricsLowUV = engineUV1.computeMetrics(envLowUV);
console.log(`  低UV (0%) - 平均ΔE: ${metricsLowUV.avgDeltaE.toFixed(2)}`);

const engineUV2 = new MuralDeteriorationEngine();
const envHighUV = { light: 200, uv: 20, humidity: 45, temperature: 20 };
for (let i = 0; i < 20; i++) engineUV2.step(0.1, envHighUV);
const metricsHighUV = engineUV2.computeMetrics(envHighUV);
console.log(`  高UV (20%) - 平均ΔE: ${metricsHighUV.avgDeltaE.toFixed(2)}`);

assertGT(metricsHighUV.avgDeltaE, metricsLowUV.avgDeltaE, '高UV环境下褪色更严重');

const uvIncrement = metricsHighUV.avgDeltaE - metricsLowUV.avgDeltaE;
assertGT(uvIncrement, 5.0, 'UV从0%到20%，ΔE增量 > 5.0');

const cinnabarState = engineUV2.getPigmentState('cinnabar');
const gypsumState = engineUV2.getPigmentState('gypsum');
assertGT(cinnabarState.deltaE, gypsumState.deltaE, '高UV下高敏感颜料(朱砂) ΔE > 低敏感颜料(石膏底)');

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试 3: 盐迁移模型 - 高湿度酥碱】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const engineSalt1 = new MuralDeteriorationEngine();
const envDry = { light: 500, uv: 5, humidity: 30, temperature: 20 };
for (let i = 0; i < 500; i++) engineSalt1.step(0.1, envDry);
const saltStateDry = engineSalt1.getSaltState();
console.log(`  低湿度 (30%) - 盐结晶: ${(saltStateDry.crystalLevel * 100).toFixed(1)}%, 酥碱: ${(saltStateDry.flakingLevel * 100).toFixed(1)}%`);

const engineSalt2 = new MuralDeteriorationEngine();
const envHumid = { light: 500, uv: 5, humidity: 85, temperature: 20 };
for (let i = 0; i < 500; i++) engineSalt2.step(0.1, envHumid);
const saltStateHumid = engineSalt2.getSaltState();
console.log(`  高湿度 (85%) - 盐结晶: ${(saltStateHumid.crystalLevel * 100).toFixed(1)}%, 酥碱: ${(saltStateHumid.flakingLevel * 100).toFixed(1)}%`);

assertGT(saltStateHumid.crystalLevel, saltStateDry.crystalLevel, '高湿度环境下盐结晶程度更高');
assertGT(saltStateHumid.flakingLevel, saltStateDry.flakingLevel, '高湿度环境下酥碱程度更高');
assertGT(saltStateHumid.crystalLevel, 0.05, '高湿度下盐结晶程度 > 5% (酥碱阈值)');

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试 4: 颜色变化模型 - CIE76色差值计算】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const engineColor = new MuralDeteriorationEngine();
const envTest = { light: 800, uv: 15, humidity: 60, temperature: 22 };
for (let i = 0; i < 50; i++) engineColor.step(0.2, envTest);

const metrics = engineColor.computeMetrics(envTest);
assertGTE(metrics.avgDeltaE, 0, '平均ΔE为非负数');
assertGTE(metrics.maxDeltaE, 0, '最大ΔE为非负数');
assert(metrics.diseaseLevel !== undefined, '包含病害等级评定', '存在', metrics.diseaseLevel);
assert(metrics.diseaseLevelColor !== undefined, '包含病害等级颜色', '存在', metrics.diseaseLevelColor);

assert(Object.keys(metrics.deltaE).length === 8, 'deltaE包含全部8种颜料', '8种', Object.keys(metrics.deltaE).length + '种');
assert(Object.keys(metrics.rgb_diff).length === 8, 'rgb_diff包含全部8种颜料', '8种', Object.keys(metrics.rgb_diff).length + '种');

console.log(`  平均ΔE: ${metrics.avgDeltaE.toFixed(2)}`);
console.log(`  最大ΔE: ${metrics.maxDeltaE.toFixed(2)}`);
console.log(`  病害等级: ${metrics.diseaseLevel}`);
console.log(`  病害颜色: ${metrics.diseaseLevelColor}`);

Object.entries(metrics.deltaE).forEach(([id, de]) => {
  const p = pigments.find(x => x.id === id);
  console.log(`    ${p?.name}: ΔE=${de.toFixed(2)}`);
});

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试 5: 褪色历史记录 - 光照相关褪色存储】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const engineHistory = new MuralDeteriorationEngine();
const history = engineHistory.getHistory();

for (let i = 0; i < 10; i++) {
  const env = { light: 300 + i * 50, uv: 5 + i, humidity: 50, temperature: 20 };
  engineHistory.step(1.0, env);
  engineHistory.recordHistory(env);
}

const records = history.getRecords();
assert(records.length === 10, '历史记录数量正确', '10条', records.length + '条');
console.log(`  历史记录数量: ${records.length} 条`);

const lightFadingData = history.getLightRelatedFading();
assert(Array.isArray(lightFadingData), '光照褪色数据为数组类型', 'Array', typeof lightFadingData);
assert(lightFadingData.length === 10, '光照褪色数据包含所有记录', '10条', lightFadingData.length + '条');
assert(lightFadingData[0].light !== undefined, '光照褪色数据包含光照强度', '存在', lightFadingData[0].light ? '存在' : '不存在');
assert(lightFadingData[0].avgDeltaE !== undefined, '光照褪色数据包含平均ΔE', '存在', lightFadingData[0].avgDeltaE !== undefined ? '存在' : '不存在');

console.log(`  光照褪色数据点: ${lightFadingData.length} 个`);
console.log('  光照-ΔE数据示例:');
lightFadingData.slice(0, 5).forEach((r, i) => {
  console.log(`    [${i}] 光照=${r.light}lux, UV=${r.uv}%, ΔE=${r.avgDeltaE.toFixed(2)}`);
});

const colorHistory = history.getColorDifferenceHistory();
assert(Array.isArray(colorHistory), '色差历史为数组类型', 'Array', typeof colorHistory);
assert(colorHistory.length === 10, '色差历史包含所有记录', '10条', colorHistory.length + '条');

console.log(`  色差历史记录: ${colorHistory.length} 条`);

const jsonData = history.exportData('json');
assert(typeof jsonData === 'string', 'JSON导出为字符串类型', 'string', typeof jsonData);
assert(jsonData.length > 0, 'JSON导出内容非空', '非空', jsonData.length > 0 ? '非空' : '空');

const csvData = history.exportData('csv');
assert(typeof csvData === 'string', 'CSV导出为字符串类型', 'string', typeof csvData);
assert(csvData.includes('time,light'), 'CSV导出包含正确表头', '包含表头', csvData.includes('time,light') ? '包含表头' : '格式错误');

console.log('  数据导出格式: JSON、CSV 均支持');

const correlation = engineHistory.getLightFadingCorrelation();
assert(correlation !== null, '光照-褪色相关性分析可用', '可用', correlation ? '可用' : '数据不足');
if (correlation) {
  console.log(`  光照褪色相关性: ${correlation.correlation}`);
  console.log(`  回归线斜率: ${correlation.slope.toFixed(6)}`);
}

console.log('');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
console.log('【测试 6: 模拟重置功能】');
console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

const engineReset = new MuralDeteriorationEngine();
const envReset = { light: 1000, uv: 20, humidity: 80, temperature: 25 };
for (let i = 0; i < 100; i++) engineReset.step(0.5, envReset);
const metricsBefore = engineReset.computeMetrics(envReset);
console.log(`  重置前 - 平均ΔE: ${metricsBefore.avgDeltaE.toFixed(2)}, 模拟时间: ${engineReset.simTime.toFixed(1)}年`);

engineReset.reset();
const metricsAfter = engineReset.computeMetrics(envReset);
console.log(`  重置后 - 平均ΔE: ${metricsAfter.avgDeltaE.toFixed(2)}, 模拟时间: ${engineReset.simTime.toFixed(1)}年`);

assert(metricsAfter.avgDeltaE === 0, '重置后平均ΔE为0', '0', metricsAfter.avgDeltaE);
assert(engineReset.simTime === 0, '重置后模拟时间为0', '0', engineReset.simTime);
assert(engineReset.getSaltState().crystalLevel === 0, '重置后盐结晶程度为0', '0', engineReset.getSaltState().crystalLevel);
assert(engineReset.getHistory().getRecords().length === 0, '重置后历史记录为空', '0条', engineReset.getHistory().getRecords().length + '条');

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
  process.exit(1);
} else {
  console.log('  🎉 文物保护框架所有测试通过！');
  console.log('');
  console.log('  框架模块:');
  console.log('    ✅ PhotochemicalModel - 光化学降解模型');
  console.log('    ✅ SaltMigrationModel - 盐迁移酥碱模型');
  console.log('    ✅ ColorChangeModel - 颜色变化与色差计算');
  console.log('    ✅ FadingHistory - 褪色历史记录与数据分析');
  console.log('    ✅ MuralDeteriorationEngine - 统一劣化引擎');
  console.log('');
  console.log('  核心功能:');
  console.log('    ✅ 紫外线强度响应 - 光降解模型');
  console.log('    ✅ 高湿度酥碱 - 盐迁移模型');
  console.log('    ✅ CIE76色差值 - 定量病害评估');
  console.log('    ✅ 光照褪色关联 - 历史数据分析');
  process.exit(0);
}
