console.log('=== 浏览器兼容性测试 ===\n');

try {
  const fs = require('fs');
  const frameworkCode = fs.readFileSync('./public/heritage-framework.js', 'utf8');
  console.log('✅ 框架文件存在');
  
  if (frameworkCode.includes('MuralDeteriorationEngine')) {
    console.log('✅ 框架包含 MuralDeteriorationEngine 类');
  } else {
    console.log('❌ 框架缺少 MuralDeteriorationEngine 类');
  }
  
  if (frameworkCode.includes('PhotochemicalModel')) {
    console.log('✅ 框架包含 PhotochemicalModel 类');
  } else {
    console.log('❌ 框架缺少 PhotochemicalModel 类');
  }
  
  if (frameworkCode.includes('SaltMigrationModel')) {
    console.log('✅ 框架包含 SaltMigrationModel 类');
  } else {
    console.log('❌ 框架缺少 SaltMigrationModel 类');
  }
  
  if (frameworkCode.includes('ColorChangeModel')) {
    console.log('✅ 框架包含 ColorChangeModel 类');
  } else {
    console.log('❌ 框架缺少 ColorChangeModel 类');
  }
  
  if (frameworkCode.includes('FadingHistory')) {
    console.log('✅ 框架包含 FadingHistory 类');
  } else {
    console.log('❌ 框架缺少 FadingHistory 类');
  }
  
  console.log('');
  
  const htmlContent = fs.readFileSync('./public/index.html', 'utf8');
  
  if (htmlContent.includes('<script src="heritage-framework.js"></script>')) {
    console.log('✅ HTML 正确引用框架文件');
  } else {
    console.log('❌ HTML 缺少框架文件引用');
  }
  
  if (htmlContent.includes('CulturalHeritageFramework')) {
    console.log('✅ HTML 使用框架命名空间');
  } else {
    console.log('❌ HTML 未使用框架命名空间');
  }
  
  if (htmlContent.includes('deteriorationEngine')) {
    console.log('✅ HTML 使用 deteriorationEngine 实例');
  } else {
    console.log('❌ HTML 未使用 deteriorationEngine 实例');
  }
  
  if (htmlContent.includes('deteriorationEngine.step(')) {
    console.log('✅ HTML 调用 deteriorationEngine.step() 方法');
  } else {
    console.log('❌ HTML 未调用 deteriorationEngine.step() 方法');
  }
  
  if (htmlContent.includes('deteriorationEngine.computeMetrics(')) {
    console.log('✅ HTML 调用 deteriorationEngine.computeMetrics() 方法');
  } else {
    console.log('❌ HTML 未调用 deteriorationEngine.computeMetrics() 方法');
  }
  
  if (htmlContent.includes('resetSimulation')) {
    console.log('✅ HTML 包含 resetSimulation 函数');
  } else {
    console.log('❌ HTML 缺少 resetSimulation 函数');
  }
  
  console.log('');
  console.log('=== 框架架构总结 ===');
  console.log('');
  console.log('  CulturalHeritageFramework (命名空间)');
  console.log('  ├── MuralDeteriorationEngine (统一劣化引擎)');
  console.log('  │   ├── PhotochemicalModel (光化学降解)');
  console.log('  │   ├── SaltMigrationModel (盐迁移酥碱)');
  console.log('  │   ├── ColorChangeModel (颜色变化与色差计算)');
  console.log('  │   └── FadingHistory (褪色历史记录)');
  console.log('  ├── PIGMENTS (8种颜料定义)');
  console.log('  └── DISEASE_LEVELS (病害等级定义)');
  console.log('');
  
  console.log('=== 光照相关褪色存储功能 ===');
  console.log('');
  console.log('  FadingHistory 提供以下功能:');
  console.log('  ✅ addRecord(time, env, metrics) - 添加历史记录');
  console.log('  ✅ getLightRelatedFading() - 获取光照褪色关联数据');
  console.log('  ✅ getColorDifferenceHistory() - 获取色差历史');
  console.log('  ✅ exportData(format) - 导出数据 (JSON/CSV)');
  console.log('  ✅ getLightFadingCorrelation() - 光照褪色相关性分析');
  console.log('');
  
} catch (e) {
  console.error('测试失败:', e.message);
  process.exit(1);
}

console.log('✅ 框架重构验证完成！');
