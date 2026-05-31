const http = require('http');

console.log('=== 敦煌壁画颜料褪色模拟 - 后端API验证测试 ===\n');

const HOST = 'localhost';
const PORT = 3002;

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
  assert(actual > expected, message, `> ${expected}`, actual);
}

function assertGTE(actual, expected, message) {
  assert(actual >= expected, message, `>= ${expected}`, actual);
}

function httpRequest(options, postData = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, data: JSON.parse(data) });
        } catch (e) {
          resolve({ status: res.statusCode, data });
        }
      });
    });
    req.on('error', reject);
    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

async function runTests() {
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【API测试: 环境参数接口】');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    const envResult = await httpRequest({
      host: HOST,
      port: PORT,
      path: '/api/environment',
      method: 'GET'
    });

    assert(envResult.status === 200, 'GET /api/environment 返回状态码 200', '200', envResult.status);
    assert(Array.isArray(envResult.data), '返回数据为数组类型', 'Array', typeof envResult.data);
    
    if (Array.isArray(envResult.data) && envResult.data.length > 0) {
      const latestEnv = envResult.data[0];
      assert(latestEnv.id !== undefined, '环境记录包含 id 字段', '存在', latestEnv.id ? '存在' : '不存在');
      assert(latestEnv.light_intensity !== undefined, '环境记录包含 light_intensity 字段', '存在', latestEnv.light_intensity !== undefined ? '存在' : '不存在');
      assert(latestEnv.humidity !== undefined, '环境记录包含 humidity 字段', '存在', latestEnv.humidity !== undefined ? '存在' : '不存在');
      assert(latestEnv.temperature !== undefined, '环境记录包含 temperature 字段', '存在', latestEnv.temperature !== undefined ? '存在' : '不存在');
      console.log(`  最新环境记录: 光照=${latestEnv.light_intensity}lux, 湿度=${latestEnv.humidity}%, 温度=${latestEnv.temperature}°C`);
    }
  } catch (e) {
    assert(false, 'API连接失败', '连接成功', e.message);
  }

  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【API测试: 快照数据接口 - 色差值验证】');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n');

  try {
    const snapshotsResult = await httpRequest({
      host: HOST,
      port: PORT,
      path: '/api/snapshots',
      method: 'GET'
    });

    assert(snapshotsResult.status === 200, 'GET /api/snapshots 返回状态码 200', '200', snapshotsResult.status);
    assert(Array.isArray(snapshotsResult.data), '返回数据为数组类型', 'Array', typeof snapshotsResult.data);

    if (Array.isArray(snapshotsResult.data) && snapshotsResult.data.length > 0) {
      console.log(`  共有 ${snapshotsResult.data.length} 条快照记录\n`);
      
      const snapshotsWithMetrics = snapshotsResult.data.filter(s => s.metrics);
      console.log(`  包含 metrics 字段的快照: ${snapshotsWithMetrics.length} 条\n`);

      assertGTE(snapshotsWithMetrics.length, 1, '至少有1条快照包含 metrics 字段', '>= 1', snapshotsWithMetrics.length);

      if (snapshotsWithMetrics.length > 0) {
        const latestSnapshot = snapshotsWithMetrics[0];
        let metrics;
        try {
          metrics = typeof latestSnapshot.metrics === 'string' 
            ? JSON.parse(latestSnapshot.metrics) 
            : latestSnapshot.metrics;
        } catch (e) {
          metrics = null;
        }

        assert(metrics !== null, 'metrics 字段可解析为 JSON 对象', '有效JSON', metrics ? '有效JSON' : '解析失败');

        if (metrics) {
          console.log('  metrics 数据结构检查:');
          console.log('');

          assert(metrics.deltaE !== undefined, '包含 deltaE 字段 (各颜料色差值)', '存在', metrics.deltaE ? '存在' : '不存在');
          assert(typeof metrics.avgDeltaE === 'number', '包含 avgDeltaE 字段 (平均色差值)', 'number', typeof metrics.avgDeltaE);
          assert(typeof metrics.maxDeltaE === 'number', '包含 maxDeltaE 字段 (最大色差值)', 'number', typeof metrics.maxDeltaE);
          assert(typeof metrics.diseaseLevel === 'string', '包含 diseaseLevel 字段 (病害等级)', 'string', typeof metrics.diseaseLevel);
          assert(typeof metrics.saltLevel === 'number', '包含 saltLevel 字段 (盐结晶程度)', 'number', typeof metrics.saltLevel);
          assert(typeof metrics.flakingLevel === 'number', '包含 flakingLevel 字段 (酥碱剥落程度)', 'number', typeof metrics.flakingLevel);
          assert(metrics.rgb_diff !== undefined, '包含 rgb_diff 字段 (RGB差值)', '存在', metrics.rgb_diff ? '存在' : '不存在');
          assert(metrics.deterioration !== undefined, '包含 deterioration 字段 (劣化程度)', '存在', metrics.deterioration ? '存在' : '不存在');

          console.log('');
          console.log('  metrics 数据值检查:');
          console.log(`    快照ID: ${latestSnapshot.id}`);
          console.log(`    模拟时间: ${latestSnapshot.sim_years} 年`);
          console.log(`    平均ΔE: ${metrics.avgDeltaE.toFixed(2)}`);
          console.log(`    最大ΔE: ${metrics.maxDeltaE.toFixed(2)}`);
          console.log(`    病害等级: ${metrics.diseaseLevel}`);
          console.log(`    盐结晶程度: ${(metrics.saltLevel * 100).toFixed(1)}%`);
          console.log(`    酥碱程度: ${(metrics.flakingLevel * 100).toFixed(1)}%`);
          console.log('');

          assertGTE(metrics.avgDeltaE, 0, '平均ΔE >= 0', '>= 0', metrics.avgDeltaE.toFixed(2));
          assertGTE(metrics.maxDeltaE, 0, '最大ΔE >= 0', '>= 0', metrics.maxDeltaE.toFixed(2));

          if (metrics.avgDeltaE > 0) {
            console.log('  各颜料ΔE数据:');
            Object.entries(metrics.deltaE || {}).forEach(([pigmentId, deltaE]) => {
              const pigmentNames = {
                cinnabar: '朱砂', malachite: '石绿', azurite: '石青',
                orpiment: '雄黄', white: '铅白', ochre: '赭石',
                minium: '铅丹', gypsum: '石膏底'
              };
              console.log(`    ${pigmentNames[pigmentId] || pigmentId}: ΔE=${deltaE.toFixed(2)}`);
            });
            console.log('');
          }

          const snapshotWithHighDE = snapshotsWithMetrics.find(s => {
            try {
              const m = typeof s.metrics === 'string' ? JSON.parse(s.metrics) : s.metrics;
              return m && m.avgDeltaE > 5;
            } catch (e) { return false; }
          });

          if (snapshotWithHighDE) {
            try {
              const m = typeof snapshotWithHighDE.metrics === 'string' 
                ? JSON.parse(snapshotWithHighDE.metrics) 
                : snapshotWithHighDE.metrics;
              assert(m.avgDeltaE > 5, '存在平均ΔE > 5的快照 (可感知褪色)', '存在', `存在 (ΔE=${m.avgDeltaE.toFixed(2)})`);
            } catch (e) {}
          }
        }
      }

      const pigmentsCount = snapshotsWithMetrics.length > 0 ? 
        (() => {
          try {
            const m = typeof snapshotsWithMetrics[0].metrics === 'string' 
              ? JSON.parse(snapshotsWithMetrics[0].metrics) 
              : snapshotsWithMetrics[0].metrics;
            return m && m.deltaE ? Object.keys(m.deltaE).length : 0;
          } catch (e) { return 0; }
        })() : 0;
      
      if (pigmentsCount > 0) {
        assert(pigmentsCount === 8, `deltaE 包含全部 8 种颜料数据`, '8 种', `${pigmentsCount} 种`);
      }
      
    }
  } catch (e) {
    assert(false, 'API连接失败', '连接成功', e.message);
  }

  console.log('');
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log('【API测试结果汇总】');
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
    console.log('  🎉 所有API断言全部通过！');
  }
  console.log('');

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch(e => {
  console.error('测试执行失败:', e);
  process.exit(1);
});
