const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
const { calculateSmelting, FURNACE_ZONES } = require('./smeltingModel');

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

const db = new sqlite3.Database('./smelting.db', (err) => {
  if (err) {
    console.error('Database opening error:', err);
  } else {
    console.log('Connected to SQLite database');
    initDatabase();
  }
});

function initDatabase() {
  db.serialize(() => {
    db.run(`CREATE TABLE IF NOT EXISTS process_params (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      charcoal_ratio REAL NOT NULL,
      air_flow REAL NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS smelting_snapshots (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      process_param_id INTEGER,
      charcoal_ratio REAL NOT NULL,
      air_flow REAL NOT NULL,
      furnace_temperature REAL NOT NULL,
      iron_production REAL NOT NULL,
      carbon_content REAL NOT NULL,
      iron_grade TEXT NOT NULL,
      temperature_distribution TEXT NOT NULL,
      zone_temps TEXT NOT NULL,
      iron_molten_level REAL NOT NULL,
      combustion_rate REAL NOT NULL,
      oxygen_partial_pressure REAL NOT NULL,
      p_o2_effective REAL NOT NULL,
      carburization_rate REAL NOT NULL,
      reduction_efficiency REAL NOT NULL,
      permeability REAL NOT NULL,
      effective_air_flow REAL NOT NULL,
      q_fuel REAL NOT NULL,
      q_loss REAL NOT NULL,
      net_heat REAL NOT NULL,
      timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (process_param_id) REFERENCES process_params(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS temp_curves (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      snapshot_id INTEGER,
      furnace_temp REAL NOT NULL,
      carbon_content REAL NOT NULL,
      iron_production REAL NOT NULL,
      combustion_rate REAL NOT NULL,
      oxygen_partial_pressure REAL NOT NULL,
      p_o2_effective REAL NOT NULL,
      reduction_efficiency REAL NOT NULL,
      charcoal_ratio REAL NOT NULL,
      air_flow REAL NOT NULL,
      recorded_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (snapshot_id) REFERENCES smelting_snapshots(id)
    )`);

    db.run(`CREATE TABLE IF NOT EXISTS ancient_sites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      period TEXT NOT NULL,
      furnace_type TEXT NOT NULL,
      furnace_height REAL NOT NULL,
      furnace_volume REAL NOT NULL,
      typical_temp REAL NOT NULL,
      typical_charcoal_ratio REAL NOT NULL,
      typical_air_flow REAL NOT NULL,
      bellows_type TEXT NOT NULL,
      iron_grade TEXT NOT NULL,
      description TEXT NOT NULL
    )`);

    db.get('SELECT COUNT(*) AS cnt FROM ancient_sites', (err, row) => {
      if (err) return;
      if (row.cnt === 0) {
        seedAncientSites();
      }
    });
  });
}

const ANCIENT_SITES_DATA = [
  {
    name: '河南安阳殷墟冶铁遗址',
    location: '河南安阳',
    period: '商代晚期 (约公元前1300年)',
    furnace_type: '圆形竖炉',
    furnace_height: 1.5,
    furnace_volume: 1.2,
    typical_temp: 1150,
    typical_charcoal_ratio: 0.25,
    typical_air_flow: 35,
    bellows_type: '皮囊鼓风',
    iron_grade: '块炼铁',
    description: '中国最早的人工冶铁遗址之一，采用简易竖炉与皮囊鼓风，主要生产块炼铁（熟铁）。'
  },
  {
    name: '湖北大冶铜绿山古铜矿',
    location: '湖北大冶',
    period: '西周至汉代 (公元前1000年-公元200年)',
    furnace_type: '椭圆形竖炉',
    furnace_height: 2.5,
    furnace_volume: 3.0,
    typical_temp: 1250,
    typical_charcoal_ratio: 0.30,
    typical_air_flow: 45,
    bellows_type: '多管鼓风',
    iron_grade: '低碳钢',
    description: '大型矿冶遗址，竖炉容积较大，采用多管鼓风技术，温度较高，可生产低碳钢。'
  },
  {
    name: '河北易县燕下都冶铁遗址',
    location: '河北易县',
    period: '战国晚期 (公元前300年)',
    furnace_type: '长方形炼炉',
    furnace_height: 2.0,
    furnace_volume: 2.5,
    typical_temp: 1200,
    typical_charcoal_ratio: 0.28,
    typical_air_flow: 40,
    bellows_type: '皮囊鼓风',
    iron_grade: '中碳钢',
    description: '战国时期重要冶铁基地，已掌握渗碳制钢技术，生产的铁制兵器锋利坚韧。'
  },
  {
    name: '河南南阳瓦房庄冶铁遗址',
    location: '河南南阳',
    period: '西汉 (公元前200年-公元8年)',
    furnace_type: '椭圆形高炉',
    furnace_height: 3.5,
    furnace_volume: 5.0,
    typical_temp: 1350,
    typical_charcoal_ratio: 0.35,
    typical_air_flow: 55,
    bellows_type: '皮囊与竖箱并用',
    iron_grade: '高碳钢',
    description: '汉代大型官营冶铁作坊，高炉炉型先进，鼓风系统完善，可连续作业，生产效率高。'
  },
  {
    name: '河南巩义铁生沟冶铁遗址',
    location: '河南巩义',
    period: '西汉至新莽 (公元前100年-公元25年)',
    furnace_type: '圆形高炉',
    furnace_height: 4.0,
    furnace_volume: 8.0,
    typical_temp: 1400,
    typical_charcoal_ratio: 0.40,
    typical_air_flow: 60,
    bellows_type: '多橐鼓风',
    iron_grade: '白口铸铁',
    description: '汉代最重要的冶铁遗址之一，出土大量高炉遗迹，已掌握生铁冶炼技术，可铸造农具与兵器。'
  },
  {
    name: '新疆库车阿艾山冶铁遗址',
    location: '新疆库车',
    period: '汉代 (公元前200年-公元200年)',
    furnace_type: '半地穴式炉',
    furnace_height: 1.8,
    furnace_volume: 2.0,
    typical_temp: 1180,
    typical_charcoal_ratio: 0.26,
    typical_air_flow: 38,
    bellows_type: '皮囊鼓风',
    iron_grade: '块炼铁',
    description: '西域地区最早的冶铁遗址，受中原技术影响又保留地方特色，主要生产块炼铁。'
  },
  {
    name: '山西晋城冶底冶铁遗址',
    location: '山西晋城',
    period: '唐代 (公元618-907年)',
    furnace_type: '高炉',
    furnace_height: 5.0,
    furnace_volume: 12.0,
    typical_temp: 1450,
    typical_charcoal_ratio: 0.45,
    typical_air_flow: 70,
    bellows_type: '木扇风箱',
    iron_grade: '灰口铸铁',
    description: '唐代著名冶铁中心，采用木扇风箱（立式双动活塞风箱），风量风压大增，炉温突破1400°C。'
  },
  {
    name: '广东佛山明清冶铁遗址',
    location: '广东佛山',
    period: '明清 (公元1368-1911年)',
    furnace_type: '大型高炉',
    furnace_height: 6.5,
    furnace_volume: 20.0,
    typical_temp: 1500,
    typical_charcoal_ratio: 0.50,
    typical_air_flow: 80,
    bellows_type: '畜力鼓风',
    iron_grade: '精炼灰口铸铁',
    description: '明清时期全国最大的冶铁中心，"佛山之冶遍天下"，采用牛拉活塞风箱，大规模生产优质铸铁。'
  }
];

function seedAncientSites() {
  const stmt = db.prepare(
    `INSERT INTO ancient_sites
      (name, location, period, furnace_type, furnace_height, furnace_volume,
       typical_temp, typical_charcoal_ratio, typical_air_flow,
       bellows_type, iron_grade, description)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  ANCIENT_SITES_DATA.forEach(site => {
    stmt.run(
      site.name, site.location, site.period, site.furnace_type,
      site.furnace_height, site.furnace_volume,
      site.typical_temp, site.typical_charcoal_ratio, site.typical_air_flow,
      site.bellows_type, site.iron_grade, site.description
    );
  });

  stmt.finalize(err => {
    if (err) {
      console.error('Seed ancient sites error:', err.message);
    } else {
      console.log('Ancient sites database initialized with', ANCIENT_SITES_DATA.length, 'records');
    }
  });
}

app.post('/api/calculate', (req, res) => {
  const { charcoalRatio, airFlow } = req.body;
  const result = calculateSmelting(charcoalRatio, airFlow);
  res.json(result);
});

app.post('/api/params', (req, res) => {
  const { name, charcoalRatio, airFlow } = req.body;

  db.run(
    'INSERT INTO process_params (name, charcoal_ratio, air_flow) VALUES (?, ?, ?)',
    [name, charcoalRatio, airFlow],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        res.json({ id: this.lastID, name, charcoalRatio, airFlow });
      }
    }
  );
});

app.get('/api/params', (req, res) => {
  db.all('SELECT * FROM process_params ORDER BY created_at DESC', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json(rows);
    }
  });
});

app.post('/api/snapshots', (req, res) => {
  const {
    processParamId, charcoalRatio, airFlow, furnaceTemp, ironProduction,
    carbonContent, ironGrade, tempDistribution, zoneTemps,
    ironMoltenLevel, combustionRate, oxygenPartialPressure,
    carburizationRate, reductionEfficiency, pO2Effective,
    permeability, effectiveAirFlow, qFuel, qLoss, netHeat
  } = req.body;

  db.run(
    `INSERT INTO smelting_snapshots
      (process_param_id, charcoal_ratio, air_flow, furnace_temperature, iron_production,
       carbon_content, iron_grade, temperature_distribution, zone_temps,
       iron_molten_level, combustion_rate, oxygen_partial_pressure, p_o2_effective,
       carburization_rate, reduction_efficiency, permeability, effective_air_flow,
       q_fuel, q_loss, net_heat)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      processParamId, charcoalRatio, airFlow, furnaceTemp, ironProduction,
      carbonContent, ironGrade, JSON.stringify(tempDistribution), JSON.stringify(zoneTemps),
      ironMoltenLevel, combustionRate, oxygenPartialPressure, pO2Effective,
      carburizationRate, reductionEfficiency, permeability, effectiveAirFlow,
      qFuel, qLoss, netHeat
    ],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        const snapshotId = this.lastID;

        db.run(
          `INSERT INTO temp_curves
            (snapshot_id, furnace_temp, carbon_content, iron_production,
             combustion_rate, oxygen_partial_pressure, p_o2_effective,
             reduction_efficiency, charcoal_ratio, air_flow)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            snapshotId, furnaceTemp, carbonContent, ironProduction,
            combustionRate, oxygenPartialPressure, pO2Effective,
            reductionEfficiency, charcoalRatio, airFlow
          ],
          (curveErr) => {
            if (curveErr) {
              console.error('Temp curve insert error:', curveErr.message);
            }
          }
        );

        res.json({ id: snapshotId });
      }
    }
  );
});

app.get('/api/snapshots', (req, res) => {
  db.all('SELECT * FROM smelting_snapshots ORDER BY timestamp DESC LIMIT 50', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      const result = rows.map(row => ({
        ...row,
        temperature_distribution: JSON.parse(row.temperature_distribution),
        zone_temps: JSON.parse(row.zone_temps)
      }));
      res.json(result);
    }
  });
});

app.get('/api/snapshots/curve', (req, res) => {
  db.all(
    `SELECT id, furnace_temp, carbon_content, iron_production,
            charcoal_ratio, air_flow, combustion_rate,
            oxygen_partial_pressure, p_o2_effective,
            reduction_efficiency, recorded_at
     FROM temp_curves ORDER BY recorded_at ASC LIMIT 200`,
    [],
    (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        const curveData = rows.map(row => ({
          id: row.id,
          furnaceTemp: row.furnace_temp,
          carbonContent: row.carbon_content,
          ironProduction: row.iron_production,
          charcoalRatio: row.charcoal_ratio,
          airFlow: row.air_flow,
          combustionRate: row.combustion_rate,
          oxygenPartialPressure: row.oxygen_partial_pressure,
          pO2Effective: row.p_o2_effective,
          reductionEfficiency: row.reduction_efficiency,
          timestamp: row.recorded_at
        }));
        res.json(curveData);
      }
    }
  );
});

app.post('/api/curve/record', (req, res) => {
  const {
    furnaceTemp, carbonContent, ironProduction,
    combustionRate, oxygenPartialPressure, pO2Effective,
    reductionEfficiency, charcoalRatio, airFlow
  } = req.body;

  db.run(
    `INSERT INTO temp_curves
      (snapshot_id, furnace_temp, carbon_content, iron_production,
       combustion_rate, oxygen_partial_pressure, p_o2_effective,
       reduction_efficiency, charcoal_ratio, air_flow)
     VALUES (NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      furnaceTemp, carbonContent, ironProduction,
      combustionRate, oxygenPartialPressure, pO2Effective,
      reductionEfficiency, charcoalRatio, airFlow
    ],
    function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        res.json({ id: this.lastID });
      }
    }
  );
});

app.delete('/api/params/:id', (req, res) => {
  const { id } = req.params;

  db.all('SELECT id FROM smelting_snapshots WHERE process_param_id = ?', [id], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }
    const snapshotIds = rows.map(r => r.id);
    const deleteCurvePromises = snapshotIds.map(sid => {
      return new Promise((resolve) => {
        db.run('DELETE FROM temp_curves WHERE snapshot_id = ?', [sid], resolve);
      });
    });
    Promise.all(deleteCurvePromises).then(() => {
      db.run('DELETE FROM smelting_snapshots WHERE process_param_id = ?', [id], (err2) => {
        if (err2) {
          res.status(500).json({ error: err2.message });
        } else {
          db.run('DELETE FROM process_params WHERE id = ?', [id], (err3) => {
            if (err3) {
              res.status(500).json({ error: err3.message });
            } else {
              res.json({ success: true });
            }
          });
        }
      });
    });
  });
});

app.get('/api/sites', (req, res) => {
  db.all('SELECT * FROM ancient_sites ORDER BY typical_temp ASC', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json(rows);
    }
  });
});

app.get('/api/sites/compare', (req, res) => {
  const { charcoalRatio, airFlow } = req.query;

  db.all('SELECT * FROM ancient_sites ORDER BY typical_temp ASC', [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
      return;
    }

    const current = calculateSmelting(parseFloat(charcoalRatio) || 0.3, parseFloat(airFlow) || 50);

    const comparisons = rows.map(site => {
      const siteSim = calculateSmelting(site.typical_charcoal_ratio, site.typical_air_flow);
      const tempDiff = current.furnaceTemp - site.typical_temp;
      const carbonDiff = current.carbonContent - (siteSim.carbonContent || 0);
      const productionDiff = current.ironProduction - (siteSim.ironProduction || 0);

      return {
        site: {
          id: site.id,
          name: site.name,
          period: site.period,
          location: site.location,
          furnaceType: site.furnace_type,
          furnaceHeight: site.furnace_height,
          furnaceVolume: site.furnace_volume,
          typicalTemp: site.typical_temp,
          typicalCharcoalRatio: site.typical_charcoal_ratio,
          typicalAirFlow: site.typical_air_flow,
          bellowsType: site.bellows_type,
          ironGrade: site.iron_grade,
          description: site.description
        },
        simulation: siteSim,
        comparison: {
          tempDiff: Math.round(tempDiff * 10) / 10,
          carbonDiff: Math.round(carbonDiff * 100) / 100,
          productionDiff: Math.round(productionDiff * 10) / 10,
          charcoalRatioDiff: Math.round((current.charcoalRatio || charcoalRatio - site.typical_charcoal_ratio) * 10000) / 100,
          airFlowDiff: Math.round((current.airFlow || airFlow - site.typical_air_flow) * 10) / 10,
          currentGrade: current.ironGrade,
          siteGrade: site.iron_grade
        }
      };
    });

    res.json({
      current: {
        charcoalRatio: parseFloat(charcoalRatio) || 0.3,
        airFlow: parseFloat(airFlow) || 50,
        furnaceTemp: current.furnaceTemp,
        carbonContent: current.carbonContent,
        ironProduction: current.ironProduction,
        ironGrade: current.ironGrade
      },
      comparisons
    });
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

module.exports = { calculateSmelting };
