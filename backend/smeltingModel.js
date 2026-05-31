const FURNACE_ZONES = [
  '炉喉', '炉身上部', '炉身中部', '炉身下部',
  '炉腰', '炉腹上部', '炉腹中部', '炉腹下部',
  '炉缸上部', '炉缸底部'
];

class CombustionModule {
  constructor() {
    this.kCombustion = 0.8;
    this.calorificValue = 80000;
    this.qLossBase = 3000;
    this.qLossConvectiveCoeff = 3.0;
    this.baseTemp = 300;
    this.tempRiseCoeff = 0.05;
  }

  calculateOxygenPartialPressure(airFlow) {
    return (airFlow / 100) * 0.21;
  }

  calculatePermeability(charcoalRatio) {
    return 1 - Math.max(0, (charcoalRatio - 0.5)) * 2.0;
  }

  calculateEffectiveAirFlow(airFlow, charcoalRatio) {
    const permeability = this.calculatePermeability(charcoalRatio);
    return airFlow * Math.max(0.4, permeability);
  }

  calculateEffectivePO2(airFlow, charcoalRatio) {
    const effectiveAirFlow = this.calculateEffectiveAirFlow(airFlow, charcoalRatio);
    return (effectiveAirFlow / 100) * 0.21;
  }

  calculateCombustionRate(charcoalRatio, pO2Effective) {
    const referencePO2 = 0.21 * 0.3;
    return this.kCombustion * charcoalRatio * pO2Effective / referencePO2;
  }

  calculateHeatBalance(combustionRate, airFlow) {
    const qFuel = combustionRate * this.calorificValue;
    const qLossConvective = airFlow * airFlow * this.qLossConvectiveCoeff;
    const qLoss = this.qLossBase + qLossConvective;
    const netHeat = Math.max(0, qFuel - qLoss);
    return { qFuel, qLoss, qLossConvective, netHeat };
  }

  calculateFurnaceTemperature(netHeat) {
    return this.baseTemp + netHeat * this.tempRiseCoeff;
  }

  run(charcoalRatio, airFlow) {
    const pO2Nominal = this.calculateOxygenPartialPressure(airFlow);
    const pO2Effective = this.calculateEffectivePO2(airFlow, charcoalRatio);
    const permeability = this.calculatePermeability(charcoalRatio);
    const effectiveAirFlow = this.calculateEffectiveAirFlow(airFlow, charcoalRatio);
    const combustionRate = this.calculateCombustionRate(charcoalRatio, pO2Effective);
    const heatBalance = this.calculateHeatBalance(combustionRate, airFlow);
    const furnaceTemp = this.calculateFurnaceTemperature(heatBalance.netHeat);

    return {
      pO2Nominal: Math.round(pO2Nominal * 1000) / 1000,
      pO2Effective: Math.round(pO2Effective * 1000) / 1000,
      permeability: Math.round(permeability * 100) / 100,
      effectiveAirFlow: Math.round(effectiveAirFlow * 10) / 10,
      combustionRate: Math.round(combustionRate * 100) / 100,
      qFuel: Math.round(heatBalance.qFuel),
      qLoss: Math.round(heatBalance.qLoss),
      netHeat: Math.round(heatBalance.netHeat),
      furnaceTemp: Math.round(furnaceTemp * 10) / 10
    };
  }
}

class ReductionModule {
  constructor() {
    this.kReduction = 0.6;
    this.activationEnergy = 12000;
    this.tempThreshold = 1100;
    this.tempRange = 500;
    this.maxProduction = 100;
  }

  calculateReductionRate(furnaceTempK, charcoalRatio) {
    return this.kReduction * Math.exp(-this.activationEnergy / furnaceTempK) * charcoalRatio;
  }

  calculateTemperatureEfficiency(furnaceTemp) {
    return Math.max(0, (furnaceTemp - this.tempThreshold) / this.tempRange);
  }

  calculateReductionEfficiency(reductionRate, tempEfficiency) {
    return Math.min(1, reductionRate * tempEfficiency * 10);
  }

  calculateIronProduction(reductionEfficiency) {
    return this.maxProduction * Math.max(0, reductionEfficiency);
  }

  run(furnaceTemp, charcoalRatio) {
    const furnaceTempK = furnaceTemp + 273;
    const reductionRate = this.calculateReductionRate(furnaceTempK, charcoalRatio);
    const tempEfficiency = this.calculateTemperatureEfficiency(furnaceTemp);
    const reductionEfficiency = this.calculateReductionEfficiency(reductionRate, tempEfficiency);
    const ironProduction = this.calculateIronProduction(reductionEfficiency);

    return {
      reductionRate: Math.round(reductionRate * 10000) / 10000,
      tempEfficiency: Math.round(tempEfficiency * 100) / 100,
      reductionEfficiency: Math.round(reductionEfficiency * 100) / 100,
      ironProduction: Math.round(ironProduction * 10) / 10
    };
  }
}

class CarburizationModule {
  constructor() {
    this.diffusionCoeff = 3.0e-4;
    this.activationEnergy = 8000;
    this.charcoalThreshold = 0.15;
    this.baseCarbon = 0.05;
    this.eutecticCarbon = 4.3;
    this.gradeThresholds = [
      { max: 0.1, grade: '纯铁' },
      { max: 0.2, grade: '低碳钢' },
      { max: 0.6, grade: '中碳钢' },
      { max: 2.0, grade: '高碳钢' },
      { max: 3.5, grade: '白口铸铁' },
      { max: Infinity, grade: '灰口铸铁' }
    ];
  }

  calculateCarburizationRate(charcoalRatio, furnaceTempK) {
    const excessCharcoal = Math.max(0, charcoalRatio - this.charcoalThreshold);
    return this.diffusionCoeff * excessCharcoal * Math.exp(-this.activationEnergy / furnaceTempK) * 1e6;
  }

  calculateCarbonContent(carburizationRate) {
    return Math.min(this.eutecticCarbon, this.baseCarbon + carburizationRate);
  }

  classifyIronGrade(carbonContent) {
    for (const threshold of this.gradeThresholds) {
      if (carbonContent < threshold.max) {
        return threshold.grade;
      }
    }
    return '灰口铸铁';
  }

  run(charcoalRatio, furnaceTemp) {
    const furnaceTempK = furnaceTemp + 273;
    const carburizationRate = this.calculateCarburizationRate(charcoalRatio, furnaceTempK);
    const carbonContent = this.calculateCarbonContent(carburizationRate);
    const ironGrade = this.classifyIronGrade(carbonContent);

    return {
      carburizationRate: Math.round(carburizationRate * 1000) / 1000,
      carbonContent: Math.round(carbonContent * 100) / 100,
      ironGrade
    };
  }
}

class TemperatureDistributionModule {
  constructor() {
    this.zoneCount = 10;
    this.zoneNames = FURNACE_ZONES;
  }

  calculateHeightFactor(normalizedHeight) {
    if (normalizedHeight < 0.3) {
      return 0.6 + normalizedHeight * 1.3;
    } else if (normalizedHeight < 0.7) {
      return 1.0;
    } else {
      return 1.0 - (normalizedHeight - 0.7) * 1.5;
    }
  }

  calculateZoneTemp(baseTemp, heightFactor, pO2Effective, combustionRate) {
    const oxygenEffect = 1 + pO2Effective * 2;
    const combustionEffect = Math.min(1.5, combustionRate * 1.2);
    const noise = 0.95 + Math.random() * 0.1;
    return baseTemp * heightFactor * oxygenEffect * combustionEffect * noise;
  }

  run(furnaceTemp, charcoalRatio, airFlow, combustionResult) {
    const tempDistribution = [];
    const zoneTemps = [];

    for (let i = 0; i < this.zoneCount; i++) {
      const normalizedHeight = i / (this.zoneCount - 1);
      const heightFactor = this.calculateHeightFactor(normalizedHeight);
      const zoneTemp = this.calculateZoneTemp(
        furnaceTemp, heightFactor,
        combustionResult.pO2Effective,
        combustionResult.combustionRate
      );
      const roundedTemp = Math.round(Math.max(0, zoneTemp) * 10) / 10;
      tempDistribution.push(roundedTemp);
      zoneTemps.push({
        zone: this.zoneNames[i],
        temp: roundedTemp,
        height: normalizedHeight
      });
    }

    return { tempDistribution, zoneTemps };
  }
}

class SmeltingFramework {
  constructor() {
    this.combustion = new CombustionModule();
    this.reduction = new ReductionModule();
    this.carburization = new CarburizationModule();
    this.tempDistribution = new TemperatureDistributionModule();
  }

  run(charcoalRatio, airFlow) {
    const combustionResult = this.combustion.run(charcoalRatio, airFlow);
    const reductionResult = this.reduction.run(combustionResult.furnaceTemp, charcoalRatio);
    const carburizationResult = this.carburization.run(charcoalRatio, combustionResult.furnaceTemp);
    const tempDistResult = this.tempDistribution.run(
      combustionResult.furnaceTemp, charcoalRatio, airFlow, combustionResult
    );

    return {
      furnaceTemp: combustionResult.furnaceTemp,
      ironProduction: reductionResult.ironProduction,
      reductionEfficiency: reductionResult.reductionEfficiency,
      carbonContent: carburizationResult.carbonContent,
      ironGrade: carburizationResult.ironGrade,
      carburizationRate: carburizationResult.carburizationRate,
      combustionRate: combustionResult.combustionRate,
      oxygenPartialPressure: combustionResult.pO2Nominal,
      pO2Effective: combustionResult.pO2Effective,
      permeability: combustionResult.permeability,
      effectiveAirFlow: combustionResult.effectiveAirFlow,
      qFuel: combustionResult.qFuel,
      qLoss: combustionResult.qLoss,
      netHeat: combustionResult.netHeat,
      reductionRate: reductionResult.reductionRate,
      tempEfficiency: reductionResult.tempEfficiency,
      tempDistribution: tempDistResult.tempDistribution,
      zoneTemps: tempDistResult.zoneTemps
    };
  }
}

const framework = new SmeltingFramework();

function calculateSmelting(charcoalRatio, airFlow) {
  return framework.run(charcoalRatio, airFlow);
}

function generateTemperatureDistribution(baseTemp, charcoalRatio, airFlow, pO2, combustionRate) {
  const module = new TemperatureDistributionModule();
  const mockCombustionResult = { pO2Effective: pO2, combustionRate };
  const result = module.run(baseTemp, charcoalRatio, airFlow, mockCombustionResult);
  return result.tempDistribution;
}

function generateZoneTempData(furnaceTemp, tempDistribution) {
  const module = new TemperatureDistributionModule();
  return module.zoneNames.map((name, i) => ({
    zone: name,
    temp: tempDistribution[i],
    height: i / (module.zoneCount - 1)
  }));
}

module.exports = {
  SmeltingFramework,
  CombustionModule,
  ReductionModule,
  CarburizationModule,
  TemperatureDistributionModule,
  calculateSmelting,
  generateTemperatureDistribution,
  generateZoneTempData,
  FURNACE_ZONES
};
