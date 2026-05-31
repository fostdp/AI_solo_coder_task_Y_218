const CulturalHeritageFramework = (function() {
  'use strict';

  const PIGMENT_DEFS = [
    { id: 'cinnabar',  name: '朱砂',   baseRGB: [220, 40, 30],   layer: 0, photosens: 0.85, uvSens: 0.92, hydroSens: 0.30, migrRate: 0.05, saltSens: 0.25 },
    { id: 'malachite', name: '石绿',   baseRGB: [40, 160, 70],   layer: 1, photosens: 0.45, uvSens: 0.60, hydroSens: 0.65, migrRate: 0.10, saltSens: 0.45 },
    { id: 'azurite',   name: '石青',   baseRGB: [30, 80, 190],   layer: 1, photosens: 0.50, uvSens: 0.65, hydroSens: 0.70, migrRate: 0.12, saltSens: 0.50 },
    { id: 'orpiment',  name: '雄黄',   baseRGB: [230, 190, 30],  layer: 0, photosens: 0.90, uvSens: 0.95, hydroSens: 0.40, migrRate: 0.06, saltSens: 0.30 },
    { id: 'white',     name: '铅白',   baseRGB: [240, 235, 220], layer: 2, photosens: 0.70, uvSens: 0.80, hydroSens: 0.85, migrRate: 0.15, saltSens: 0.70 },
    { id: 'ochre',     name: '赭石',   baseRGB: [170, 100, 40],  layer: 0, photosens: 0.25, uvSens: 0.35, hydroSens: 0.20, migrRate: 0.02, saltSens: 0.15 },
    { id: 'minium',    name: '铅丹',   baseRGB: [210, 80, 20],   layer: 0, photosens: 0.75, uvSens: 0.85, hydroSens: 0.60, migrRate: 0.08, saltSens: 0.55 },
    { id: 'gypsum',    name: '石膏底', baseRGB: [210, 200, 180], layer: 3, photosens: 0.10, uvSens: 0.15, hydroSens: 0.90, migrRate: 0.20, saltSens: 0.95 }
  ];

  const DISEASE_LEVELS = [
    { threshold: 2,  level: '完好',   color: '#27ae60' },
    { threshold: 5,  level: '轻微',   color: '#2ecc71' },
    { threshold: 10, level: '中等',   color: '#f39c12' },
    { threshold: 20, level: '严重',   color: '#e67e22' },
    { threshold: 35, level: '极重',   color: '#e74c3c' },
    { threshold: Infinity, level: '濒危', color: '#c0392b' }
  ];

  class PhotochemicalModel {
    constructor() {
      this.name = '光化学降解模型';
      this.version = '1.0.0';
    }

    calculateRates(pigment, env) {
      const L = env.light / 1000;
      const UV = env.uv / 100;
      const T = env.temperature;
      const arrhenius = Math.exp(-0.5 * (1 / (T + 273) - 1 / 293) * 6000);
      return {
        k_photo: pigment.photosens * L * arrhenius * 2.5,
        k_uv: pigment.uvSens * UV * L * arrhenius * 8.0,
        k_bleach: (pigment.photosens + pigment.uvSens) / 2 * (L + UV) * arrhenius * 1.5,
        k_darken: pigment.photosens * L * 0.2 * (1 + (env.humidity / 100) * 0.4)
      };
    }

    applyDamage(state, rates, dt) {
      state.fadingLevel = Math.min(1, state.fadingLevel + rates.k_photo * dt);
      state.uvDamageLevel = Math.min(1, state.uvDamageLevel + rates.k_uv * dt);
      state.photoBleachLevel = Math.min(1, state.photoBleachLevel + rates.k_bleach * dt);
      state.darkeningLevel = Math.min(0.6, state.darkeningLevel + rates.k_darken * dt);
      return state;
    }
  }

  class SaltMigrationModel {
    constructor() {
      this.name = '盐迁移酥碱模型';
      this.version = '1.0.0';
      this.thresholdHigh = 0.75;
      this.thresholdLow = 0.55;
    }

    calculateRates(pigment, env) {
      const H = env.humidity / 100;
      const T = env.temperature;
      const arrhenius = Math.exp(-0.5 * (1 / (T + 273) - 1 / 293) * 6000);
      return {
        k_hydro: pigment.hydroSens * H * arrhenius * 1.5,
        k_migr: pigment.migrRate * H * arrhenius * 0.6,
        k_salt: pigment.saltSens * H * arrhenius * 2.0
      };
    }

    applyDamage(state, rates, dt) {
      state.migrationLevel = Math.min(1, state.migrationLevel + rates.k_migr * dt);
      return state;
    }

    updateSaltState(saltState, env, dt) {
      const H = env.humidity / 100;
      const T = env.temperature;
      let rate = 0;

      if (H > this.thresholdHigh) {
        rate = (H - this.thresholdHigh) * 2.5;
      } else if (H < this.thresholdLow) {
        rate = -(this.thresholdLow - H) * 0.5;
      }

      const tempFactor = 1 + (T - 20) * 0.02;
      saltState.crystalLevel = Math.max(0, Math.min(1, saltState.crystalLevel + rate * dt * 0.3 * tempFactor));

      if (H > this.thresholdHigh) {
        saltState.efflorescence = Math.min(1, saltState.efflorescence + (H - this.thresholdHigh) * dt * 0.08);
      } else if (H < 0.5) {
        saltState.efflorescence = Math.max(0, saltState.efflorescence - (0.5 - H) * dt * 0.02);
      }

      if (saltState.crystalLevel > 0.4) {
        saltState.flakingLevel = Math.min(1, saltState.flakingLevel + (saltState.crystalLevel - 0.4) * dt * 0.05);
      }

      return saltState;
    }
  }

  class ColorChangeModel {
    constructor() {
      this.name = '颜色变化模型';
      this.version = '1.0.0';
    }

    rgbToLab(r, g, b) {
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

    deltaE76(rgb1, rgb2) {
      const lab1 = this.rgbToLab(rgb1[0], rgb1[1], rgb1[2]);
      const lab2 = this.rgbToLab(rgb2[0], rgb2[1], rgb2[2]);
      return Math.sqrt(
        Math.pow(lab1[0] - lab2[0], 2) +
        Math.pow(lab1[1] - lab2[1], 2) +
        Math.pow(lab1[2] - lab2[2], 2)
      );
    }

    computeRGB(pigment, state, saltDamage) {
      const photoFade = 1 - (state.fadingLevel * 0.5 + state.uvDamageLevel * 0.8 + state.photoBleachLevel * 0.6);
      const darken = 1 - state.darkeningLevel * 0.5;
      const migShift = state.migrationLevel * 0.4;
      const saltFade = 1 - saltDamage * 0.4;
      const totalFade = photoFade * darken * saltFade;

      const rgb = [...pigment.baseRGB];
      for (let i = 0; i < 3; i++) {
        rgb[i] = rgb[i] * totalFade;
        if (i === 1) rgb[i] += migShift * 25;
        if (i === 2) rgb[i] += migShift * 20;
        if (saltDamage > 0.2) rgb[i] += saltDamage * 15;
        rgb[i] = Math.max(0, Math.min(255, Math.round(rgb[i])));
      }
      return rgb;
    }

    getDiseaseLevel(avgDeltaE) {
      for (const level of DISEASE_LEVELS) {
        if (avgDeltaE < level.threshold) {
          return level;
        }
      }
      return DISEASE_LEVELS[DISEASE_LEVELS.length - 1];
    }
  }

  class FadingHistory {
    constructor(maxRecords = 1000) {
      this.maxRecords = maxRecords;
      this.records = [];
      this.listeners = [];
    }

    addRecord(time, env, metrics) {
      const record = {
        timestamp: Date.now(),
        simTime: time,
        environment: { ...env },
        metrics: JSON.parse(JSON.stringify(metrics))
      };
      this.records.push(record);
      if (this.records.length > this.maxRecords) {
        this.records.shift();
      }
      this.notifyListeners('add', record);
      return record;
    }

    getRecords(filter = {}) {
      let results = [...this.records];
      if (filter.startTime !== undefined) {
        results = results.filter(r => r.simTime >= filter.startTime);
      }
      if (filter.endTime !== undefined) {
        results = results.filter(r => r.simTime <= filter.endTime);
      }
      if (filter.limit !== undefined) {
        results = results.slice(-filter.limit);
      }
      return results;
    }

    getLightRelatedFading() {
      return this.records.map(r => ({
        time: r.simTime,
        light: r.environment.light,
        uv: r.environment.uv,
        avgDeltaE: r.metrics.avgDeltaE,
        maxDeltaE: r.metrics.maxDeltaE,
        fadingByPigment: { ...r.metrics.deltaE }
      }));
    }

    getColorDifferenceHistory() {
      if (this.records.length === 0) return [];
      const baseRecord = this.records[0];
      return this.records.map(r => ({
        time: r.simTime,
        deltaE: { ...r.metrics.deltaE },
        avgDeltaE: r.metrics.avgDeltaE,
        changeFromBase: r.metrics.avgDeltaE - baseRecord.metrics.avgDeltaE
      }));
    }

    exportData(format = 'json') {
      if (format === 'json') {
        return JSON.stringify(this.records, null, 2);
      } else if (format === 'csv') {
        const headers = ['time', 'light', 'uv', 'humidity', 'temperature', 'avgDeltaE', 'maxDeltaE', 'diseaseLevel'];
        const rows = this.records.map(r => [
          r.simTime,
          r.environment.light,
          r.environment.uv,
          r.environment.humidity,
          r.environment.temperature,
          r.metrics.avgDeltaE,
          r.metrics.maxDeltaE,
          r.metrics.diseaseLevel
        ].join(','));
        return [headers.join(','), ...rows].join('\n');
      }
      return this.records;
    }

    subscribe(callback) {
      this.listeners.push(callback);
      return () => {
        this.listeners = this.listeners.filter(l => l !== callback);
      };
    }

    notifyListeners(event, data) {
      this.listeners.forEach(l => l(event, data));
    }

    clear() {
      this.records = [];
      this.notifyListeners('clear', null);
    }
  }

  class MuralDeteriorationEngine {
    constructor() {
      this.models = {
        photochemical: new PhotochemicalModel(),
        saltMigration: new SaltMigrationModel(),
        color: new ColorChangeModel()
      };
      this.history = new FadingHistory(500);
      this.pigmentState = {};
      this.saltState = { crystalLevel: 0, efflorescence: 0, flakingLevel: 0 };
      this.simTime = 0;
      this.pigments = PIGMENT_DEFS;
      this._initState();
    }

    _initState() {
      PIGMENT_DEFS.forEach(p => {
        this.pigmentState[p.id] = {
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
      this.saltState = { crystalLevel: 0, efflorescence: 0, flakingLevel: 0 };
      this.simTime = 0;
      this.history.clear();
    }

    reset() {
      this._initState();
    }

    step(dt, environment) {
      this.models.saltMigration.updateSaltState(this.saltState, environment, dt);

      PIGMENT_DEFS.forEach(p => {
        const state = this.pigmentState[p.id];
        const photoRates = this.models.photochemical.calculateRates(p, environment);
        const saltRates = this.models.saltMigration.calculateRates(p, environment);

        this.models.photochemical.applyDamage(state, photoRates, dt);
        this.models.saltMigration.applyDamage(state, saltRates, dt);

        state.saltDamageLevel = Math.min(1, state.saltDamageLevel + saltRates.k_salt * this.saltState.crystalLevel * dt);
        state.deteriorationLevel = state.fadingLevel + state.uvDamageLevel * 0.5 + saltRates.k_hydro * dt + state.saltDamageLevel * 0.3;
        state.deteriorationLevel = Math.min(1, state.deteriorationLevel);

        state.currentRGB = this.models.color.computeRGB(p, state, state.saltDamageLevel);
        state.deltaE = this.models.color.deltaE76(p.baseRGB, state.currentRGB);
      });

      this.simTime += dt;
      return this.simTime;
    }

    recordHistory(environment) {
      const metrics = this.computeMetrics(environment);
      return this.history.addRecord(this.simTime, environment, metrics);
    }

    computeMetrics(environment) {
      const metrics = {
        deltaE: {},
        rgb_diff: {},
        deterioration: {},
        avgDeltaE: 0,
        maxDeltaE: 0,
        minDeltaE: Infinity,
        saltLevel: this.saltState.crystalLevel,
        efflorescenceLevel: this.saltState.efflorescence,
        flakingLevel: this.saltState.flakingLevel,
        envParams: { ...environment },
        diseaseLevel: '',
        diseaseLevelColor: ''
      };

      let sumDE = 0;
      PIGMENT_DEFS.forEach(p => {
        const st = this.pigmentState[p.id];
        metrics.deltaE[p.id] = st.deltaE;
        metrics.rgb_diff[p.id] = [
          st.currentRGB[0] - p.baseRGB[0],
          st.currentRGB[1] - p.baseRGB[1],
          st.currentRGB[2] - p.baseRGB[2]
        ];
        metrics.deterioration[p.id] = st.deteriorationLevel;
        sumDE += st.deltaE;
        metrics.maxDeltaE = Math.max(metrics.maxDeltaE, st.deltaE);
        metrics.minDeltaE = Math.min(metrics.minDeltaE, st.deltaE);
      });
      metrics.avgDeltaE = sumDE / PIGMENT_DEFS.length;
      if (metrics.minDeltaE === Infinity) metrics.minDeltaE = 0;

      const diseaseInfo = this.models.color.getDiseaseLevel(metrics.avgDeltaE);
      metrics.diseaseLevel = diseaseInfo.level;
      metrics.diseaseLevelColor = diseaseInfo.color;

      return metrics;
    }

    getPigmentState(pigmentId) {
      return this.pigmentState[pigmentId];
    }

    getAllPigmentStates() {
      return { ...this.pigmentState };
    }

    getSaltState() {
      return { ...this.saltState };
    }

    getPigmentDefinition(pigmentId) {
      return PIGMENT_DEFS.find(p => p.id === pigmentId);
    }

    getAllPigmentDefinitions() {
      return [...PIGMENT_DEFS];
    }

    getHistory() {
      return this.history;
    }

    getLightFadingCorrelation() {
      const records = this.history.getLightRelatedFading();
      if (records.length < 2) return null;

      let sumLight = 0, sumDE = 0, sumLightDE = 0, sumLight2 = 0;
      records.forEach(r => {
        sumLight += r.light;
        sumDE += r.avgDeltaE;
        sumLightDE += r.light * r.avgDeltaE;
        sumLight2 += r.light * r.light;
      });

      const n = records.length;
      const slope = (n * sumLightDE - sumLight * sumDE) / (n * sumLight2 - sumLight * sumLight);
      const intercept = (sumDE - slope * sumLight) / n;

      return {
        slope,
        intercept,
        correlation: slope > 0.1 ? '强正相关' : slope > 0.01 ? '弱正相关' : '无明显相关',
        dataPoints: records
      };
    }
  }

  return {
    MuralDeteriorationEngine,
    PhotochemicalModel,
    SaltMigrationModel,
    ColorChangeModel,
    FadingHistory,
    PIGMENTS: PIGMENT_DEFS,
    DISEASE_LEVELS
  };
})();

if (typeof module !== 'undefined' && module.exports) {
  module.exports = CulturalHeritageFramework;
}
