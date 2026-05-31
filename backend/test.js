const assert = require('assert');
const http = require('http');
const {
  SmeltingFramework, CombustionModule, ReductionModule,
  CarburizationModule, TemperatureDistributionModule,
  calculateSmelting, FURNACE_ZONES
} = require('./smeltingModel');

const results = { passed: 0, failed: 0, failures: [] };

function assertTest(testName, condition, detail) {
  if (condition) {
    results.passed++;
    console.log(`  ✅ PASS: ${testName}`);
  } else {
    results.failed++;
    results.failures.push({ test: testName, detail: detail || '条件不满足' });
    console.log(`  ❌ FAIL: ${testName} — ${detail || '条件不满足'}`);
  }
}

function httpPost(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request({
      hostname: 'localhost', port: 3000, path, method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(data) }
    }, (res) => {
      let chunks = '';
      res.on('data', (c) => { chunks += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(chunks)); }
        catch (e) { reject(new Error(`解析响应失败: ${chunks}`)); }
      });
    });
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function httpGet(path) {
  return new Promise((resolve, reject) => {
    http.get(`http://localhost:3000${path}`, (res) => {
      let chunks = '';
      res.on('data', (c) => { chunks += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(chunks)); }
        catch (e) { reject(new Error(`解析响应失败: ${chunks}`)); }
      });
    }).on('error', reject);
  });
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

async function runTests() {
  console.log('\n============================================================');
  console.log('  古代冶铁炉温控制模拟 - 重构后测试验证报告');
  console.log('  框架: SmeltingFramework = Combustion + Reduction + Carburization');
  console.log('============================================================\n');

  console.log('━━━ 模块0: SmeltingFramework框架结构验证 ━━━\n');

  const framework = new SmeltingFramework();

  assertTest(
    'F0.1 框架包含combustion模块(CombustionModule实例)',
    framework.combustion instanceof CombustionModule,
    `类型: ${typeof framework.combustion}`
  );

  assertTest(
    'F0.2 框架包含reduction模块(ReductionModule实例)',
    framework.reduction instanceof ReductionModule,
    `类型: ${typeof framework.reduction}`
  );

  assertTest(
    'F0.3 框架包含carburization模块(CarburizationModule实例)',
    framework.carburization instanceof CarburizationModule,
    `类型: ${typeof framework.carburization}`
  );

  assertTest(
    'F0.4 框架包含tempDistribution模块',
    framework.tempDistribution instanceof TemperatureDistributionModule,
    `类型: ${typeof framework.tempDistribution}`
  );

  const fullResult = framework.run(0.3, 50);
  console.log(`  框架run(0.3, 50)完整输出字段: ${Object.keys(fullResult).join(', ')}`);

  assertTest(
    'F0.5 框架输出包含所有燃烧模块字段',
    typeof fullResult.combustionRate === 'number' && typeof fullResult.oxygenPartialPressure === 'number' && typeof fullResult.pO2Effective === 'number' && typeof fullResult.permeability === 'number',
    `combustionRate=${fullResult.combustionRate}, pO2=${fullResult.oxygenPartialPressure}, pO2Eff=${fullResult.pO2Effective}, perm=${fullResult.permeability}`
  );

  assertTest(
    'F0.6 框架输出包含所有还原模块字段',
    typeof fullResult.ironProduction === 'number' && typeof fullResult.reductionEfficiency === 'number',
    `ironProduction=${fullResult.ironProduction}, reductionEfficiency=${fullResult.reductionEfficiency}`
  );

  assertTest(
    'F0.7 框架输出包含所有渗碳模块字段',
    typeof fullResult.carbonContent === 'number' && typeof fullResult.carburizationRate === 'number' && typeof fullResult.ironGrade === 'string',
    `carbonContent=${fullResult.carbonContent}, carburizationRate=${fullResult.carburizationRate}, ironGrade=${fullResult.ironGrade}`
  );

  assertTest(
    'F0.8 FURNACE_ZONES常量包含10个区域名称',
    Array.isArray(FURNACE_ZONES) && FURNACE_ZONES.length === 10,
    `长度: ${FURNACE_ZONES.length}`
  );

  console.log('\n━━━ 模块1: CombustionModule — 氧分压关联燃烧速率 ━━━\n');

  const combustion = new CombustionModule();
  const airflowLevels = [10, 20, 30, 40, 50, 60, 70, 80, 90, 100];
  const airflowResults = airflowLevels.map(af => ({
    airFlow: af,
    result: calculateSmelting(0.3, af)
  }));

  console.log('  鼓风量-燃烧模块输出 (charcoalRatio=0.3):');
  airflowResults.forEach(r => {
    console.log(`    airFlow=${String(r.airFlow).padStart(3)} → temp=${r.result.furnaceTemp}°C, combRate=${r.result.combustionRate}, pO2=${r.result.oxygenPartialPressure}, pO2Eff=${r.result.pO2Effective}`);
  });
  console.log('');

  assertTest(
    'T1.1 鼓风量10→50时炉温应升高',
    airflowResults[4].result.furnaceTemp > airflowResults[0].result.furnaceTemp,
    `airFlow=10: ${airflowResults[0].result.furnaceTemp}°C, airFlow=50: ${airflowResults[4].result.furnaceTemp}°C`
  );

  assertTest(
    'T1.2 鼓风量50→80时炉温应升高',
    airflowResults[7].result.furnaceTemp > airflowResults[4].result.furnaceTemp,
    `airFlow=50: ${airflowResults[4].result.furnaceTemp}°C, airFlow=80: ${airflowResults[7].result.furnaceTemp}°C`
  );

  let monotonicIncrease = true;
  let nonMonotonicPair = null;
  for (let i = 1; i < airflowResults.length; i++) {
    if (airflowResults[i].result.furnaceTemp <= airflowResults[i - 1].result.furnaceTemp) {
      monotonicIncrease = false;
      nonMonotonicPair = `airFlow ${airflowResults[i-1].airFlow}→${airflowResults[i].airFlow}: ${airflowResults[i-1].result.furnaceTemp}→${airflowResults[i].result.furnaceTemp}`;
      break;
    }
  }
  assertTest(
    'T1.3 鼓风量10→100全程炉温单调递增',
    monotonicIncrease,
    nonMonotonicPair || '全程单调递增'
  );

  assertTest(
    'T1.4 鼓风量增加时氧分压(pO₂)应升高',
    airflowResults[7].result.oxygenPartialPressure > airflowResults[4].result.oxygenPartialPressure,
    `airFlow=50: pO2=${airflowResults[4].result.oxygenPartialPressure}, airFlow=80: pO2=${airflowResults[7].result.oxygenPartialPressure}`
  );

  assertTest(
    'T1.5 鼓风量增加时有效pO₂应升高',
    airflowResults[7].result.pO2Effective > airflowResults[4].result.pO2Effective,
    `airFlow=50: pO2Eff=${airflowResults[4].result.pO2Effective}, airFlow=80: pO2Eff=${airflowResults[7].result.pO2Effective}`
  );

  assertTest(
    'T1.6 鼓风量增加时燃烧速率应升高',
    airflowResults[7].result.combustionRate > airflowResults[4].result.combustionRate,
    `airFlow=50: rate=${airflowResults[4].result.combustionRate}, airFlow=80: rate=${airflowResults[7].result.combustionRate}`
  );

  assertTest(
    'T1.7 燃烧速率计算直接使用pO₂Effective(非pO₂Nominal)',
    combustion.calculateCombustionRate(0.3, 0.1) !== combustion.calculateCombustionRate(0.3, 0.05),
    `pO2=0.1: rate=${combustion.calculateCombustionRate(0.3, 0.1).toFixed(4)}, pO2=0.05: rate=${combustion.calculateCombustionRate(0.3, 0.05).toFixed(4)}`
  );

  const highCharcoalResult = calculateSmelting(0.7, 50);

  assertTest(
    'T1.8 高木炭(0.7)时透气性<1',
    highCharcoalResult.permeability < 1,
    `permeability at charcoal=0.7: ${highCharcoalResult.permeability}`
  );

  assertTest(
    'T1.9 高木炭(0.7)时pO2Effective < pO2Nominal',
    highCharcoalResult.pO2Effective < highCharcoalResult.oxygenPartialPressure,
    `pO2Nominal=${highCharcoalResult.oxygenPartialPressure}, pO2Effective=${highCharcoalResult.pO2Effective}`
  );

  console.log('\n━━━ 模块2: CarburizationModule — 渗碳与碳扩散 ━━━\n');

  const carburization = new CarburizationModule();
  const charcoalLevels = [0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40, 0.50, 0.60, 0.70, 0.80];
  const charcoalResults = charcoalLevels.map(cr => ({
    charcoalRatio: cr,
    result: calculateSmelting(cr, 60)
  }));

  console.log('  木炭比例-渗碳模块输出 (airFlow=60):');
  charcoalResults.forEach(r => {
    console.log(`    charcoal=${(r.charcoalRatio * 100).toFixed(0).padStart(3)}% → carbon=${r.result.carbonContent}%C, grade=${r.result.ironGrade}, carbRate=${r.result.carburizationRate}, perm=${r.result.permeability}`);
  });
  console.log('');

  assertTest(
    'T2.1 木炭比例10%→30%时含碳量应增加',
    charcoalResults[4].result.carbonContent > charcoalResults[0].result.carbonContent,
    `charcoal=10%: ${charcoalResults[0].result.carbonContent}%C, charcoal=30%: ${charcoalResults[4].result.carbonContent}%C`
  );

  assertTest(
    'T2.2 高木炭(60%)含碳量>0.6%(高碳钢或铸铁)',
    charcoalResults[8].result.carbonContent > 0.6,
    `charcoal=60%: ${charcoalResults[8].result.carbonContent}%C, grade=${charcoalResults[8].result.ironGrade}`
  );

  assertTest(
    'T2.3 极高木炭(80%)应产出铸铁(含碳量>2.0%)',
    charcoalResults[10].result.carbonContent > 2.0,
    `charcoal=80%: ${charcoalResults[10].result.carbonContent}%C, grade=${charcoalResults[10].result.ironGrade}`
  );

  assertTest(
    'T2.4 渗碳速率随木炭比例增加而增加(10%→30%)',
    charcoalResults[4].result.carburizationRate > charcoalResults[0].result.carburizationRate,
    `charcoal=10%: ${charcoalResults[0].result.carburizationRate}, charcoal=30%: ${charcoalResults[4].result.carburizationRate}`
  );

  assertTest(
    'T2.5 含碳量上限不超过4.3%(铁碳共晶点)',
    charcoalResults.every(r => r.result.carbonContent <= 4.3),
    `最大值: ${Math.max(...charcoalResults.map(r => r.result.carbonContent))}%C`
  );

  assertTest(
    'T2.6 CarburizationModule.classifyIronGrade独立可调用',
    carburization.classifyIronGrade(0.05) === '纯铁' && carburization.classifyIronGrade(3.8) === '灰口铸铁',
    `0.05%→${carburization.classifyIronGrade(0.05)}, 3.8%→${carburization.classifyIronGrade(3.8)}`
  );

  console.log('\n━━━ 模块4: ancient_sites古代冶铁遗址数据库 ━━━\n');

  try {
    const sites = await httpGet('/api/sites');

    assertTest(
      'T4.1 /api/sites端点可访问并返回数组',
      Array.isArray(sites),
      `返回类型: ${typeof sites}`
    );

    assertTest(
      'T4.2 遗址数据库包含8条记录',
      sites.length === 8,
      `实际记录数: ${sites.length}`
    );

    if (sites.length > 0) {
      const siteNames = sites.map(s => s.name);
      const expectedSites = [
        '河南安阳殷墟冶铁遗址', '湖北大冶铜绿山古铜矿',
        '河北易县燕下都冶铁遗址', '河南南阳瓦房庄冶铁遗址',
        '河南巩义铁生沟冶铁遗址', '新疆库车阿艾山冶铁遗址',
        '山西晋城冶底冶铁遗址', '广东佛山明清冶铁遗址'
      ];

      assertTest(
        'T4.3 包含全部8个著名冶铁遗址名称',
        expectedSites.every(name => siteNames.includes(name)),
        `缺失: ${expectedSites.filter(name => !siteNames.includes(name)).join(', ')}`
      );

      const tempOrdered = sites.every((s, i) =>
        i === 0 || sites[i].typical_temp >= sites[i - 1].typical_temp
      );

      assertTest(
        'T4.4 遗址按典型温度升序排列',
        tempOrdered,
        `温度序列: ${sites.map(s => s.typical_temp).join('→')}`
      );

      sites.forEach(site => {
        assertTest(
          `T4.5 遗址"${site.name}"关键字段非空`,
          site.name && site.location && site.period && site.furnace_type &&
          site.furnace_height > 0 && site.furnace_volume > 0 &&
          site.typical_temp > 0 && site.typical_charcoal_ratio > 0 &&
          site.typical_air_flow > 0 && site.bellows_type &&
          site.iron_grade && site.description,
          `温度: ${site.typical_temp}°C, 容积: ${site.furnace_volume}m³`
        );
      });

      const anyin = sites.find(s => s.name.includes('殷墟'));
      if (anyin) {
        assertTest(
          'T4.6 殷墟遗址典型温度1150°C (块炼铁温度范围)',
          anyin.typical_temp === 1150,
          `实际温度: ${anyin.typical_temp}°C`
        );
        assertTest(
          'T4.7 殷墟产品为"块炼铁"',
          anyin.iron_grade === '块炼铁',
          `实际: ${anyin.iron_grade}`
        );
        assertTest(
          'T4.8 殷墟鼓风方式为"皮囊鼓风"',
          anyin.bellows_type === '皮囊鼓风',
          `实际: ${anyin.bellows_type}`
        );
      }

      const foshan = sites.find(s => s.name.includes('佛山'));
      if (foshan) {
        assertTest(
          'T4.9 佛山明清典型温度1500°C (最高)',
          foshan.typical_temp === 1500,
          `实际温度: ${foshan.typical_temp}°C`
        );
        assertTest(
          'T4.10 佛山产品为"精炼灰口铸铁"',
          foshan.iron_grade === '精炼灰口铸铁',
          `实际: ${foshan.iron_grade}`
        );
        assertTest(
          'T4.11 佛山鼓风方式为"畜力鼓风"',
          foshan.bellows_type === '畜力鼓风',
          `实际: ${foshan.bellows_type}`
        );
        assertTest(
          'T4.12 佛山木炭比例50% (最高)',
          foshan.typical_charcoal_ratio === 0.5,
          `实际: ${foshan.typical_charcoal_ratio}`
        );
      }
    }

    await sleep(200);

    const compareResult = await httpGet('/api/sites/compare?charcoalRatio=0.3&airFlow=50');

    assertTest(
      'T4.13 /api/sites/compare端点可访问',
      compareResult !== null && typeof compareResult === 'object',
      `返回类型: ${typeof compareResult}`
    );

    assertTest(
      'T4.14 对比结果包含current字段',
      compareResult.current && typeof compareResult.current === 'object',
      `current字段: ${JSON.stringify(compareResult.current)}`
    );

    assertTest(
      'T4.15 对比结果包含comparisons数组',
      Array.isArray(compareResult.comparisons) && compareResult.comparisons.length === 8,
      `对比记录数: ${compareResult.comparisons?.length}`
    );

    if (compareResult.comparisons && compareResult.comparisons.length > 0) {
      const firstComp = compareResult.comparisons[0];

      assertTest(
        'T4.16 对比项包含site对象',
        firstComp.site && typeof firstComp.site === 'object',
        `site对象: ${JSON.stringify(firstComp.site)}`
      );

      assertTest(
        'T4.17 对比项包含simulation对象',
        firstComp.simulation && typeof firstComp.simulation === 'object',
        `simulation对象存在`
      );

      assertTest(
        'T4.18 对比项包含comparison对象',
        firstComp.comparison && typeof firstComp.comparison === 'object',
        `comparison对象存在`
      );

      assertTest(
        'T4.19 comparison包含tempDiff差值字段',
        typeof firstComp.comparison.tempDiff === 'number',
        `tempDiff: ${firstComp.comparison.tempDiff}`
      );

      assertTest(
        'T4.20 comparison包含carbonDiff差值字段',
        typeof firstComp.comparison.carbonDiff === 'number',
        `carbonDiff: ${firstComp.comparison.carbonDiff}`
      );

      assertTest(
        'T4.21 comparison包含productionDiff差值字段',
        typeof firstComp.comparison.productionDiff === 'number',
        `productionDiff: ${firstComp.comparison.productionDiff}`
      );

      assertTest(
        'T4.22 comparison包含charcoalRatioDiff差值字段',
        typeof firstComp.comparison.charcoalRatioDiff === 'number',
        `charcoalRatioDiff: ${firstComp.comparison.charcoalRatioDiff}`
      );

      assertTest(
        'T4.23 comparison包含airFlowDiff差值字段',
        typeof firstComp.comparison.airFlowDiff === 'number',
        `airFlowDiff: ${firstComp.comparison.airFlowDiff}`
      );

      assertTest(
        'T4.24 comparison包含currentGrade和siteGrade字段',
        firstComp.comparison.currentGrade && firstComp.comparison.siteGrade,
        `current: ${firstComp.comparison.currentGrade}, site: ${firstComp.comparison.siteGrade}`
      );

      assertTest(
        'T4.25 与殷墟对比时, 典型参数0.3/50 vs 殷墟0.25/35 炉温应高于殷墟',
        firstComp.comparison.tempDiff > 0,
        `温差: ${firstComp.comparison.tempDiff}°C`
      );
    }

  } catch (err) {
    console.log(`  ⚠️ 遗址API测试连接失败: ${err.message}`);
    const t4Tests = Array.from({length: 25}, (_, i) => `T4.${i + 1}`);
    t4Tests.forEach(t => assertTest(t, false, `API不可达: ${err.message}`));
  }

  console.log('\n━━━ 模块3: temp_curves炉温曲线存储与API ━━━\n');

  try {
    const r1 = calculateSmelting(0.3, 50);

    await httpPost('/api/snapshots', {
      processParamId: null,
      charcoalRatio: 0.3,
      airFlow: 50,
      furnaceTemp: r1.furnaceTemp,
      ironProduction: r1.ironProduction,
      carbonContent: r1.carbonContent,
      ironGrade: r1.ironGrade,
      tempDistribution: r1.tempDistribution,
      zoneTemps: r1.zoneTemps,
      ironMoltenLevel: 0.5,
      combustionRate: r1.combustionRate,
      oxygenPartialPressure: r1.oxygenPartialPressure,
      pO2Effective: r1.pO2Effective,
      carburizationRate: r1.carburizationRate,
      reductionEfficiency: r1.reductionEfficiency,
      permeability: r1.permeability,
      effectiveAirFlow: r1.effectiveAirFlow,
      qFuel: r1.qFuel,
      qLoss: r1.qLoss,
      netHeat: r1.netHeat
    });

    await sleep(200);

    const r2 = calculateSmelting(0.6, 80);

    await httpPost('/api/snapshots', {
      processParamId: null,
      charcoalRatio: 0.6,
      airFlow: 80,
      furnaceTemp: r2.furnaceTemp,
      ironProduction: r2.ironProduction,
      carbonContent: r2.carbonContent,
      ironGrade: r2.ironGrade,
      tempDistribution: r2.tempDistribution,
      zoneTemps: r2.zoneTemps,
      ironMoltenLevel: 0.8,
      combustionRate: r2.combustionRate,
      oxygenPartialPressure: r2.oxygenPartialPressure,
      pO2Effective: r2.pO2Effective,
      carburizationRate: r2.carburizationRate,
      reductionEfficiency: r2.reductionEfficiency,
      permeability: r2.permeability,
      effectiveAirFlow: r2.effectiveAirFlow,
      qFuel: r2.qFuel,
      qLoss: r2.qLoss,
      netHeat: r2.netHeat
    });

    await sleep(200);

    const curveData = await httpGet('/api/snapshots/curve');

    assertTest(
      'T3.1 /api/snapshots/curve端点可访问并返回数组',
      Array.isArray(curveData),
      `返回类型: ${typeof curveData}`
    );

    assertTest(
      'T3.2 曲线数据至少2条(快照自动写入temp_curves)',
      curveData.length >= 2,
      `实际记录数: ${curveData.length}`
    );

    if (curveData.length >= 1) {
      const first = curveData[0];
      console.log(`  曲线数据第1条: ${JSON.stringify(first)}`);

      assertTest(
        'T3.3 曲线数据包含furnaceTemp(炉温)',
        typeof first.furnaceTemp === 'number',
        `furnaceTemp: ${first.furnaceTemp}`
      );

      assertTest(
        'T3.4 曲线数据包含carbonContent(含碳量)',
        typeof first.carbonContent === 'number',
        `carbonContent: ${first.carbonContent}`
      );

      assertTest(
        'T3.5 曲线数据包含combustionRate(燃烧速率)',
        typeof first.combustionRate === 'number',
        `combustionRate: ${first.combustionRate}`
      );

      assertTest(
        'T3.6 曲线数据包含oxygenPartialPressure(pO₂)',
        typeof first.oxygenPartialPressure === 'number',
        `oxygenPartialPressure: ${first.oxygenPartialPressure}`
      );

      assertTest(
        'T3.7 曲线数据包含pO2Effective(有效pO₂)',
        typeof first.pO2Effective === 'number',
        `pO2Effective: ${first.pO2Effective}`
      );

      assertTest(
        'T3.8 曲线数据包含reductionEfficiency(还原效率)',
        typeof first.reductionEfficiency === 'number',
        `reductionEfficiency: ${first.reductionEfficiency}`
      );

      assertTest(
        'T3.9 曲线数据包含timestamp',
        typeof first.timestamp === 'string' && first.timestamp.length > 0,
        `timestamp: ${first.timestamp}`
      );
    } else {
      ['T3.3','T3.4','T3.5','T3.6','T3.7','T3.8','T3.9'].forEach(t => {
        assertTest(t, false, '无曲线数据');
      });
    }

    if (curveData.length >= 2) {
      const second = curveData[curveData.length - 1];

      assertTest(
        'T3.10 第2条快照炉温高于第1条(0.3/50 vs 0.6/80)',
        second.furnaceTemp > curveData[0].furnaceTemp,
        `第1条: ${curveData[0].furnaceTemp}°C, 最后一条: ${second.furnaceTemp}°C`
      );

      assertTest(
        'T3.11 第2条快照含碳量高于第1条',
        second.carbonContent > curveData[0].carbonContent,
        `第1条: ${curveData[0].carbonContent}%C, 最后一条: ${second.carbonContent}%C`
      );
    } else {
      ['T3.10','T3.11'].forEach(t => assertTest(t, false, '曲线数据不足'));
    }

    await httpPost('/api/curve/record', {
      furnaceTemp: 1500,
      carbonContent: 1.5,
      ironProduction: 50,
      combustionRate: 0.6,
      oxygenPartialPressure: 0.15,
      pO2Effective: 0.12,
      reductionEfficiency: 0.4,
      charcoalRatio: 0.4,
      airFlow: 70
    });
    await sleep(200);

    const curveAfterRecord = await httpGet('/api/snapshots/curve');
    assertTest(
      'T3.12 /api/curve/record可独立写入曲线数据点',
      curveAfterRecord.length > curveData.length,
      `写入前: ${curveData.length}, 写入后: ${curveAfterRecord.length}`
    );

    const snapshots = await httpGet('/api/snapshots');
    assertTest(
      'T3.13 快照包含p_o2_effective字段',
      snapshots.length > 0 && typeof snapshots[0].p_o2_effective === 'number',
      `p_o2_effective: ${snapshots[0]?.p_o2_effective}`
    );

    assertTest(
      'T3.14 快照包含permeability字段',
      snapshots.length > 0 && typeof snapshots[0].permeability === 'number',
      `permeability: ${snapshots[0]?.permeability}`
    );

    assertTest(
      'T3.15 快照包含q_fuel/q_loss/net_heat热平衡字段',
      snapshots.length > 0 && typeof snapshots[0].q_fuel === 'number' && typeof snapshots[0].q_loss === 'number' && typeof snapshots[0].net_heat === 'number',
      `q_fuel=${snapshots[0]?.q_fuel}, q_loss=${snapshots[0]?.q_loss}, net_heat=${snapshots[0]?.net_heat}`
    );

  } catch (err) {
    console.log(`  ⚠️ API测试连接失败: ${err.message}`);
    const t3Tests = ['T3.1','T3.2','T3.3','T3.4','T3.5','T3.6','T3.7','T3.8','T3.9','T3.10','T3.11','T3.12','T3.13','T3.14','T3.15'];
    t3Tests.forEach(t => assertTest(t, false, `API不可达: ${err.message}`));
  }

  console.log('\n============================================================');
  console.log('  测试结果汇总');
  console.log('============================================================');
  console.log(`  总计: ${results.passed + results.failed} 项`);
  console.log(`  通过: ${results.passed} 项 ✅`);
  console.log(`  失败: ${results.failed} 项 ❌`);
  console.log('');

  if (results.failures.length > 0) {
    console.log('  ━━━ 失败用例明细 ━━━');
    results.failures.forEach((f, i) => {
      console.log(`  ${i + 1}. [${f.test}]`);
      console.log(`     原因: ${f.detail}`);
      console.log('');
    });
  } else {
    console.log('  🎉 全部通过，无失败用例！');
  }

  process.exit(results.failed > 0 ? 1 : 0);
}

runTests().catch(err => {
  console.error('测试运行异常:', err);
  process.exit(2);
});
