const canvas = document.getElementById('furnaceCanvas');
const ctx = canvas.getContext('2d');
const curveCanvas = document.getElementById('curveCanvas');
const curveCtx = curveCanvas.getContext('2d');

let state = {
    charcoalRatio: 0.3,
    airFlow: 50,
    furnaceTemp: 0,
    ironProduction: 0,
    tempDistribution: [],
    zoneTemps: [],
    ironMoltenLevel: 0,
    reductionEfficiency: 0,
    combustionRate: 0,
    oxygenPartialPressure: 0,
    pO2Effective: 0,
    permeability: 0,
    carbonContent: 0,
    carburizationRate: 0,
    ironGrade: '--',
    isSimulating: false,
    animationId: null,
    currentParamId: null,
    particles: [],
    curveData: [],
    sitesData: [],
    compareData: null,
    selectedSite: null
};

const charcoalRatioSlider = document.getElementById('charcoalRatio');
const charcoalRatioInput = document.getElementById('charcoalRatioInput');
const airFlowSlider = document.getElementById('airFlow');
const airFlowInput = document.getElementById('airFlowInput');
const charcoalValue = document.getElementById('charcoalValue');
const airFlowValue = document.getElementById('airFlowValue');
const furnaceTempDisplay = document.getElementById('furnaceTemp');
const ironProductionDisplay = document.getElementById('ironProduction');
const reductionEfficiencyDisplay = document.getElementById('reductionEfficiency');
const combustionRateDisplay = document.getElementById('combustionRate');
const oxygenPPDisplay = document.getElementById('oxygenPP');
const pO2EffectiveDisplay = document.getElementById('pO2Effective');
const permeabilityDisplay = document.getElementById('permeability');
const carbonContentDisplay = document.getElementById('carbonContent');
const carburizationRateDisplay = document.getElementById('carburizationRate');
const ironGradeDisplay = document.getElementById('ironGrade');

function init() {
    charcoalRatioSlider.addEventListener('input', (e) => {
        state.charcoalRatio = parseFloat(e.target.value);
        charcoalValue.textContent = state.charcoalRatio.toFixed(2);
        charcoalRatioInput.value = state.charcoalRatio.toFixed(2);
        if (state.isSimulating) calculateSmelting();
    });

    charcoalRatioInput.addEventListener('change', (e) => {
        let val = parseFloat(e.target.value);
        val = Math.max(0.1, Math.min(0.8, val));
        state.charcoalRatio = val;
        charcoalValue.textContent = val.toFixed(2);
        charcoalRatioSlider.value = val;
        if (state.isSimulating) calculateSmelting();
    });

    airFlowSlider.addEventListener('input', (e) => {
        state.airFlow = parseFloat(e.target.value);
        airFlowValue.textContent = state.airFlow;
        airFlowInput.value = state.airFlow;
        if (state.isSimulating) calculateSmelting();
    });

    airFlowInput.addEventListener('change', (e) => {
        let val = parseInt(e.target.value);
        val = Math.max(10, Math.min(100, val));
        state.airFlow = val;
        airFlowValue.textContent = val;
        airFlowSlider.value = val;
        if (state.isSimulating) calculateSmelting();
    });

    document.getElementById('startSimBtn').addEventListener('click', toggleSimulation);
    document.getElementById('saveParamBtn').addEventListener('click', showParamModal);
    document.getElementById('snapshotBtn').addEventListener('click', takeSnapshot);
    document.getElementById('confirmSave').addEventListener('click', saveParam);
    document.getElementById('cancelSave').addEventListener('click', hideParamModal);
    document.getElementById('refreshCompareBtn').addEventListener('click', loadSitesCompare);
    document.getElementById('refreshSitesBtn').addEventListener('click', loadSitesCompare);
    document.getElementById('refreshCurveBtn').addEventListener('click', loadCurveData);
    document.getElementById('closeSiteBtn').addEventListener('click', hideSiteDetailModal);
    document.getElementById('applySiteBtn').addEventListener('click', applySelectedSiteParams);

    loadParamHistory();
    loadSnapshotHistory();
    loadCurveData();
    loadSitesCompare();
    drawFurnace();
    drawCurveChart();
}

function toggleSimulation() {
    const btn = document.getElementById('startSimBtn');
    if (state.isSimulating) {
        state.isSimulating = false;
        btn.textContent = '▶️ 开始模拟';
        if (state.animationId) {
            cancelAnimationFrame(state.animationId);
        }
    } else {
        state.isSimulating = true;
        btn.textContent = '⏸️ 暂停模拟';
        calculateSmelting();
        startAnimation();
    }
}

async function calculateSmelting() {
    try {
        const response = await fetch('http://localhost:3000/api/calculate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                charcoalRatio: state.charcoalRatio,
                airFlow: state.airFlow
            })
        });

        const result = await response.json();
        state.furnaceTemp = result.furnaceTemp;
        state.ironProduction = result.ironProduction;
        state.tempDistribution = result.tempDistribution;
        state.zoneTemps = result.zoneTemps;
        state.reductionEfficiency = result.reductionEfficiency;
        state.combustionRate = result.combustionRate;
        state.oxygenPartialPressure = result.oxygenPartialPressure;
        state.pO2Effective = result.pO2Effective;
        state.permeability = result.permeability;
        state.carbonContent = result.carbonContent;
        state.carburizationRate = result.carburizationRate;
        state.ironGrade = result.ironGrade;

        updateDisplay();
        recordCurvePoint();
    } catch (error) {
        console.error('Calculation error:', error);
    }
}

async function recordCurvePoint() {
    try {
        await fetch('http://localhost:3000/api/curve/record', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                furnaceTemp: state.furnaceTemp,
                carbonContent: state.carbonContent,
                ironProduction: state.ironProduction,
                combustionRate: state.combustionRate,
                oxygenPartialPressure: state.oxygenPartialPressure,
                pO2Effective: state.pO2Effective,
                reductionEfficiency: state.reductionEfficiency,
                charcoalRatio: state.charcoalRatio,
                airFlow: state.airFlow
            })
        });
    } catch (error) {
        console.error('Curve record error:', error);
    }
}

async function loadCurveData() {
    try {
        const response = await fetch('http://localhost:3000/api/snapshots/curve');
        state.curveData = await response.json();
        drawCurveChart();
    } catch (error) {
        console.error('Load curve error:', error);
    }
}

async function loadSitesCompare() {
    try {
        const response = await fetch(
            `http://localhost:3000/api/sites/compare?charcoalRatio=${state.charcoalRatio}&airFlow=${state.airFlow}`
        );
        state.compareData = await response.json();
        state.sitesData = state.compareData.comparisons;
        renderSitesCompare();
    } catch (error) {
        console.error('Load sites compare error:', error);
        document.getElementById('sitesCompare').innerHTML =
            '<div class="sites-loading">加载遗址对比失败，请检查服务器连接</div>';
    }
}

function renderSitesCompare() {
    const container = document.getElementById('sitesCompare');
    if (!state.compareData || !state.sitesData || state.sitesData.length === 0) {
        container.innerHTML = '<div class="sites-loading">暂无遗址对比数据</div>';
        return;
    }

    const maxTempDiff = Math.max(
        ...state.sitesData.map(s => Math.abs(s.comparison.tempDiff))
    ) || 500;

    container.innerHTML = state.sitesData.map(site => {
        const tempDiff = site.comparison.tempDiff;
        const tempBarWidth = Math.min(100, (Math.abs(tempDiff) / maxTempDiff) * 100);
        const tempColor = tempDiff >= 0 ? '#ff6b6b' : '#4ecdc4';
        const tempSign = tempDiff >= 0 ? '+' : '';

        const prodDiff = site.comparison.productionDiff;
        const prodBarWidth = Math.min(100, (Math.abs(prodDiff) / (100 || 10)) * 100);
        const prodColor = prodDiff >= 0 ? '#ffd700' : '#ff9ff3';
        const prodSign = prodDiff >= 0 ? '+' : '';

        const carbDiff = site.comparison.carbonDiff;
        const carbBarWidth = Math.min(100, (Math.abs(carbDiff) / 5) * 100);
        const carbColor = carbDiff >= 0 ? '#ff9ff3' : '#54a0ff';
        const carbSign = carbDiff >= 0 ? '+' : '';

        return `
            <div class="site-card" data-site-id="${site.site.id}">
                <div class="site-name">${site.site.name}</div>
                <div class="site-period">${site.site.period} · ${site.site.location}</div>
                <div class="site-stats">
                    <div><span class="label">炉型:</span><span class="value">${site.site.furnaceType}</span></div>
                    <div><span class="label">容积:</span><span class="value">${site.site.furnaceVolume} m³</span></div>
                    <div><span class="label">典型温度:</span><span class="value">${site.site.typicalTemp}°C</span></div>
                    <div><span class="label">产品:</span><span class="value">${site.site.ironGrade}</span></div>
                    <div><span class="label">木炭比例:</span><span class="value">${(site.site.typicalCharcoalRatio * 100).toFixed(0)}%</span></div>
                    <div><span class="label">鼓风方式:</span><span class="value">${site.site.bellowsType}</span></div>
                </div>
                <span class="site-grade">${site.site.ironGrade}</span>
                <div class="compare-bars">
                    <div class="compare-bar">
                        <span class="compare-label">炉温差</span>
                        <div class="compare-bar-bg">
                            <div class="compare-bar-fill" style="width: ${tempBarWidth}%; background: ${tempColor};"></div>
                        </div>
                        <span class="compare-value" style="color: ${tempColor};">${tempSign}${tempDiff.toFixed(1)}°C</span>
                    </div>
                    <div class="compare-bar">
                        <span class="compare-label">产量差</span>
                        <div class="compare-bar-bg">
                            <div class="compare-bar-fill" style="width: ${prodBarWidth}%; background: ${prodColor};"></div>
                        </div>
                        <span class="compare-value" style="color: ${prodColor};">${prodSign}${prodDiff.toFixed(1)}</span>
                    </div>
                    <div class="compare-bar">
                        <span class="compare-label">含碳差</span>
                        <div class="compare-bar-bg">
                            <div class="compare-bar-fill" style="width: ${carbBarWidth}%; background: ${carbColor};"></div>
                        </div>
                        <span class="compare-value" style="color: ${carbColor};">${carbSign}${carbDiff.toFixed(2)}%</span>
                    </div>
                </div>
            </div>
        `;
    }).join('');

    container.querySelectorAll('.site-card').forEach(card => {
        card.addEventListener('click', () => {
            const siteId = parseInt(card.dataset.siteId);
            showSiteDetailModal(siteId);
        });
    });
}

function showSiteDetailModal(siteId) {
    const siteData = state.sitesData.find(s => s.site.id === siteId);
    if (!siteData) return;

    state.selectedSite = siteData;

    document.getElementById('siteDetailTitle').textContent = siteData.site.name;

    const body = document.getElementById('siteDetailBody');
    body.innerHTML = `
        <div class="detail-section">
            <h4>📜 基本信息</h4>
            <div class="detail-grid">
                <div class="detail-item"><span class="label">年代:</span><span class="value">${siteData.site.period}</span></div>
                <div class="detail-item"><span class="label">地点:</span><span class="value">${siteData.site.location}</span></div>
                <div class="detail-item"><span class="label">炉型:</span><span class="value">${siteData.site.furnaceType}</span></div>
                <div class="detail-item"><span class="label">容积:</span><span class="value">${siteData.site.furnaceVolume} m³</span></div>
                <div class="detail-item"><span class="label">炉高:</span><span class="value">${siteData.site.furnaceHeight} m</span></div>
                <div class="detail-item"><span class="label">典型炉温:</span><span class="value">${siteData.site.typicalTemp}°C</span></div>
                <div class="detail-item"><span class="label">木炭比例:</span><span class="value">${(siteData.site.typicalCharcoalRatio * 100).toFixed(0)}%</span></div>
                <div class="detail-item"><span class="label">鼓风量:</span><span class="value">${siteData.site.typicalAirFlow}</span></div>
                <div class="detail-item"><span class="label">鼓风方式:</span><span class="value">${siteData.site.bellowsType}</span></div>
                <div class="detail-item"><span class="label">生产品种:</span><span class="value">${siteData.site.ironGrade}</span></div>
            </div>
        </div>

        <div class="detail-section">
            <h4>📊 模拟对比（当前参数 vs 该遗址）</h4>
            <div class="detail-grid">
                <div class="detail-item">
                    <span class="label">炉温:</span>
                    <span class="value">当前 ${state.furnaceTemp}°C vs 遗址 ${siteData.site.typicalTemp}°C (差: ${siteData.comparison.tempDiff >= 0 ? '+' : ''}${siteData.comparison.tempDiff.toFixed(1)}°C)</span>
                </div>
                <div class="detail-item">
                    <span class="label">含碳量:</span>
                    <span class="value">当前 ${state.carbonContent}%C vs 模拟 ${siteData.simulation.carbonContent}%C</span>
                </div>
                <div class="detail-item">
                    <span class="label">生铁产量:</span>
                    <span class="value">当前 ${state.ironProduction} kg/h vs 模拟 ${siteData.simulation.ironProduction} kg/h</span>
                </div>
                <div class="detail-item">
                    <span class="label">生铁等级:</span>
                    <span class="value">当前 ${state.ironGrade} vs 遗址 ${siteData.site.ironGrade}</span>
                </div>
                <div class="detail-item">
                    <span class="label">燃烧速率:</span>
                    <span class="value">当前 ${state.combustionRate} vs 模拟 ${siteData.simulation.combustionRate}</span>
                </div>
                <div class="detail-item">
                    <span class="label">还原效率:</span>
                    <span class="value">当前 ${(state.reductionEfficiency * 100).toFixed(0)}% vs 模拟 ${(siteData.simulation.reductionEfficiency * 100).toFixed(0)}%</span>
                </div>
            </div>
        </div>

        <div class="detail-section">
            <h4>📝 历史描述</h4>
            <p class="detail-desc">${siteData.site.description}</p>
        </div>
    `;

    document.getElementById('siteDetailModal').classList.add('show');
}

function hideSiteDetailModal() {
    document.getElementById('siteDetailModal').classList.remove('show');
    state.selectedSite = null;
}

function applySelectedSiteParams() {
    if (!state.selectedSite) return;

    const cr = state.selectedSite.site.typicalCharcoalRatio;
    const af = state.selectedSite.site.typicalAirFlow;

    state.charcoalRatio = cr;
    state.airFlow = af;

    charcoalRatioSlider.value = cr;
    charcoalRatioInput.value = cr.toFixed(2);
    charcoalValue.textContent = cr.toFixed(2);
    airFlowSlider.value = af;
    airFlowInput.value = af;
    airFlowValue.textContent = af;

    hideSiteDetailModal();

    if (state.isSimulating) {
        calculateSmelting();
        loadSitesCompare();
    }
}

function updateDisplay() {
    furnaceTempDisplay.textContent = `${state.furnaceTemp} °C`;
    ironProductionDisplay.textContent = `${state.ironProduction} kg/h`;
    reductionEfficiencyDisplay.textContent = `${Math.round(state.reductionEfficiency * 100)} %`;
    combustionRateDisplay.textContent = `${state.combustionRate}`;
    oxygenPPDisplay.textContent = `${state.oxygenPartialPressure} atm`;
    pO2EffectiveDisplay.textContent = `${state.pO2Effective} atm`;
    permeabilityDisplay.textContent = `${state.permeability}`;
    carbonContentDisplay.textContent = `${state.carbonContent} %C`;
    carburizationRateDisplay.textContent = `${state.carburizationRate}`;
    ironGradeDisplay.textContent = state.ironGrade;

    if (state.furnaceTemp >= 1400) {
        furnaceTempDisplay.style.color = '#ff4444';
    } else if (state.furnaceTemp >= 1100) {
        furnaceTempDisplay.style.color = '#ff8844';
    } else {
        furnaceTempDisplay.style.color = '#ffcc00';
    }

    if (state.carbonContent > 2.0) {
        carbonContentDisplay.style.color = '#ff6b6b';
        ironGradeDisplay.style.color = '#ff6b6b';
    } else if (state.carbonContent > 0.6) {
        carbonContentDisplay.style.color = '#ff9ff3';
        ironGradeDisplay.style.color = '#54a0ff';
    } else {
        carbonContentDisplay.style.color = '#4ecdc4';
        ironGradeDisplay.style.color = '#54a0ff';
    }

    if (state.isSimulating && state.sitesData.length > 0) {
        loadSitesCompare();
    }
}

function startAnimation() {
    let lastCalcTime = 0;
    const calcInterval = 2000;

    function animate(timestamp) {
        if (!state.isSimulating) return;

        if (state.ironProduction > 0) {
            state.ironMoltenLevel = Math.min(1, state.ironMoltenLevel + 0.002);
        }

        if (timestamp - lastCalcTime > calcInterval) {
            calculateSmelting();
            lastCalcTime = timestamp;
        }

        generateParticles();
        updateParticles();
        drawFurnace();
        drawCurveChart();

        state.animationId = requestAnimationFrame(animate);
    }
    animate(0);
}

function generateParticles() {
    if (state.isSimulating && state.furnaceTemp > 800 && Math.random() > 0.7) {
        const pO2Norm = state.oxygenPartialPressure / 0.21;
        const particleCount = Math.floor(pO2Norm * 2) + 1;
        for (let n = 0; n < particleCount; n++) {
            if (Math.random() > 0.5) {
                state.particles.push({
                    x: 280 + Math.random() * 140,
                    y: 400,
                    vx: (Math.random() - 0.5) * 2 * pO2Norm,
                    vy: -2 - Math.random() * 3 * pO2Norm,
                    size: 3 + Math.random() * 4,
                    life: 1,
                    decay: 0.01 + Math.random() * 0.02
                });
            }
        }
    }
}

function updateParticles() {
    state.particles = state.particles.filter(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life -= p.decay;
        return p.life > 0;
    });
}

function drawFurnace() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    drawBackground();
    drawFurnaceBody();
    drawTemperatureField();
    drawTemperatureZones();
    drawIsotherms();
    drawZoneLabels();
    drawIronMolten();
    drawAirBellows();
    drawFlameParticles();
    drawCarburizationIndicator();
    drawFurnaceDetails();
}

function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, '#1a1a2e');
    gradient.addColorStop(1, '#0f0f1a');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = 'rgba(255,255,255,0.02)';
    for (let i = 0; i < 50; i++) {
        const x = (i * 137) % canvas.width;
        const y = (i * 89) % canvas.height;
        ctx.beginPath();
        ctx.arc(x, y, 1, 0, Math.PI * 2);
        ctx.fill();
    }
}

function drawFurnaceBody() {
    ctx.save();

    const furnaceGradient = ctx.createLinearGradient(200, 100, 480, 100);
    furnaceGradient.addColorStop(0, '#3a2718');
    furnaceGradient.addColorStop(0.15, '#5a3720');
    furnaceGradient.addColorStop(0.5, '#7b4423');
    furnaceGradient.addColorStop(0.85, '#5a3720');
    furnaceGradient.addColorStop(1, '#3a2718');

    ctx.fillStyle = furnaceGradient;
    ctx.beginPath();
    ctx.moveTo(240, 100);
    ctx.lineTo(220, 120);
    ctx.lineTo(200, 160);
    ctx.lineTo(190, 240);
    ctx.lineTo(195, 320);
    ctx.lineTo(210, 400);
    ctx.lineTo(240, 460);
    ctx.lineTo(460, 460);
    ctx.lineTo(490, 400);
    ctx.lineTo(505, 320);
    ctx.lineTo(510, 240);
    ctx.lineTo(500, 160);
    ctx.lineTo(480, 120);
    ctx.lineTo(460, 100);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#2d1f14';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.strokeStyle = '#5a4a3a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(230, 110);
    ctx.lineTo(212, 130);
    ctx.lineTo(195, 170);
    ctx.lineTo(188, 240);
    ctx.lineTo(192, 320);
    ctx.lineTo(206, 400);
    ctx.lineTo(235, 455);
    ctx.moveTo(470, 110);
    ctx.lineTo(488, 130);
    ctx.lineTo(505, 170);
    ctx.lineTo(512, 240);
    ctx.lineTo(508, 320);
    ctx.lineTo(494, 400);
    ctx.lineTo(465, 455);
    ctx.stroke();

    ctx.fillStyle = '#8b7355';
    ctx.fillRect(310, 75, 80, 35);
    ctx.strokeStyle = '#5a4a3a';
    ctx.lineWidth = 2;
    ctx.strokeRect(310, 75, 80, 35);

    ctx.fillStyle = '#6b5540';
    ctx.fillRect(185, 460, 330, 25);
    ctx.strokeStyle = '#4a3a2a';
    ctx.lineWidth = 3;
    ctx.strokeRect(185, 460, 330, 25);

    ctx.fillStyle = '#5a4a3a';
    ctx.fillRect(175, 485, 350, 15);

    ctx.fillStyle = '#8b6914';
    ctx.fillRect(170, 290, 30, 80);
    ctx.strokeStyle = '#5a4a0a';
    ctx.lineWidth = 2;
    ctx.strokeRect(170, 290, 30, 80);

    ctx.fillStyle = '#2d1f14';
    ctx.beginPath();
    ctx.arc(185, 330, 12, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
}

function drawTemperatureField() {
    if (state.tempDistribution.length < 2) return;

    const furnaceLeft = 200;
    const furnaceRight = 500;
    const furnaceTop = 140;
    const furnaceBottom = 450;

    const gradient = ctx.createLinearGradient(furnaceLeft, furnaceTop, furnaceLeft, furnaceBottom);

    const tempValues = state.tempDistribution;
    const maxTemp = Math.max(...tempValues);
    const minTemp = Math.min(...tempValues);
    const range = maxTemp - minTemp || 1;

    for (let i = 0; i < tempValues.length; i++) {
        const pos = i / (tempValues.length - 1);
        const temp = tempValues[i];
        const norm = (temp - minTemp) / range;

        let r, g, b;
        if (temp >= 1400) {
            r = 255; g = Math.round(80 - (temp - 1400) / 400 * 80); b = 0;
        } else if (temp >= 1100) {
            r = 255; g = Math.round(69 + (temp - 1100) / 300 * 31); b = Math.round((temp - 1100) / 300 * 100);
        } else if (temp >= 800) {
            r = 255; g = Math.round(165 - (1100 - temp) / 300 * 100); b = 0;
        } else {
            r = Math.round(255 * (temp / 800)); g = Math.round(165 * (temp / 800)); b = 0;
        }

        gradient.addColorStop(pos, `rgba(${r}, ${g}, ${b}, ${0.3 + norm * 0.4})`);
    }

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(240, 140);
    ctx.lineTo(200, 160);
    ctx.lineTo(190, 240);
    ctx.lineTo(195, 320);
    ctx.lineTo(210, 400);
    ctx.lineTo(240, 450);
    ctx.lineTo(460, 450);
    ctx.lineTo(490, 400);
    ctx.lineTo(505, 320);
    ctx.lineTo(510, 240);
    ctx.lineTo(500, 160);
    ctx.lineTo(460, 140);
    ctx.closePath();
    ctx.fill();
}

function drawTemperatureZones() {
    if (state.tempDistribution.length === 0) return;

    const zoneCount = state.tempDistribution.length;
    const zonePoints = [
        { left: 240, right: 460, y: 140 },
        { left: 225, right: 475, y: 170 },
        { left: 210, right: 490, y: 200 },
        { left: 200, right: 500, y: 240 },
        { left: 195, right: 505, y: 280 },
        { left: 195, right: 505, y: 320 },
        { left: 198, right: 502, y: 360 },
        { left: 205, right: 495, y: 395 },
        { left: 220, right: 480, y: 425 },
        { left: 240, right: 460, y: 450 }
    ];

    for (let i = 0; i < zoneCount; i++) {
        const temp = state.tempDistribution[i];
        const color = getTemperatureColor(temp);

        ctx.fillStyle = color;
        ctx.globalAlpha = 0.5;

        const p1 = zonePoints[i];
        const p2 = zonePoints[Math.min(i + 1, zoneCount - 1)];

        ctx.beginPath();
        ctx.moveTo(p1.left, p1.y);
        ctx.lineTo(p2.left, p2.y);
        ctx.lineTo(p2.right, p2.y);
        ctx.lineTo(p1.right, p1.y);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = '#fff';
        ctx.globalAlpha = 0.9;
        ctx.font = 'bold 11px Arial';
        ctx.textAlign = 'center';
        const midY = (p1.y + p2.y) / 2;
        ctx.fillText(`${Math.round(temp)}°C`, 350, midY + 4);
    }

    ctx.globalAlpha = 1;
}

function drawIsotherms() {
    if (state.tempDistribution.length < 2) return;

    const isothermTargets = [900, 1100, 1200, 1300, 1400, 1500];
    const tempVals = state.tempDistribution;

    const zoneYs = [155, 185, 220, 260, 300, 340, 377, 410, 437, 450];

    isothermTargets.forEach(target => {
        let found = false;
        for (let i = 1; i < tempVals.length; i++) {
            if ((tempVals[i - 1] < target && tempVals[i] >= target) ||
                (tempVals[i - 1] >= target && tempVals[i] < target)) {

                const t = (target - tempVals[i - 1]) / (tempVals[i] - tempVals[i - 1]);
                const y = zoneYs[i - 1] + t * (zoneYs[i] - zoneYs[i - 1]);

                ctx.strokeStyle = 'rgba(78, 205, 196, 0.6)';
                ctx.lineWidth = 1.5;
                ctx.setLineDash([4, 2]);

                ctx.beginPath();
                const leftEdge = 195 + (y - 140) / (450 - 140) * 25;
                const rightEdge = 505 - (y - 140) / (450 - 140) * 25;
                ctx.moveTo(leftEdge, y);
                ctx.bezierCurveTo(280, y - 5, 420, y + 5, rightEdge, y);
                ctx.stroke();

                ctx.setLineDash([]);

                ctx.fillStyle = 'rgba(78, 205, 196, 0.9)';
                ctx.font = 'bold 10px Arial';
                ctx.textAlign = 'left';
                ctx.fillText(`${target}°C`, rightEdge + 5, y + 3);

                found = true;
                break;
            }
        }
    });
}

function drawZoneLabels() {
    const zoneNames = [
        '炉喉', '炉身上部', '炉身中部', '炉身下部',
        '炉腰', '炉腹上部', '炉腹中部', '炉腹下部',
        '炉缸上部', '炉缸底部'
    ];
    const zoneYs = [155, 185, 220, 260, 300, 340, 377, 410, 437, 450];

    ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.font = '9px Arial';
    ctx.textAlign = 'right';

    zoneNames.forEach((name, i) => {
        const y = zoneYs[i];
        ctx.fillText(name, 190, y);
    });
}

function getTemperatureColor(temp) {
    if (temp >= 1400) {
        const intensity = Math.min(1, (temp - 1400) / 200);
        return `rgb(${255}, ${Math.round(100 - intensity * 100)}, 0)`;
    } else if (temp >= 1100) {
        const ratio = (temp - 1100) / 300;
        return `rgb(${255}, ${Math.round(69 + ratio * 31)}, ${Math.round(0 + ratio * 100)})`;
    } else {
        const ratio = Math.max(0, (temp - 400) / 700);
        return `rgb(${Math.round(255 * ratio)}, ${Math.round(165 * ratio)}, 0)`;
    }
}

function drawIronMolten() {
    const maxLevel = 90;
    const level = state.ironMoltenLevel * maxLevel;

    if (level <= 0) return;

    let topColor, midColor, botColor;
    if (state.carbonContent > 2.0) {
        topColor = '#ffaa00';
        midColor = '#ff7700';
        botColor = '#cc5500';
    } else if (state.carbonContent > 0.6) {
        topColor = '#ffdd00';
        midColor = '#ffbb00';
        botColor = '#cc8400';
    } else {
        topColor = '#ffee66';
        midColor = '#ffdd00';
        botColor = '#ccaa00';
    }

    const ironGradient = ctx.createLinearGradient(240, 460 - level, 240, 460);
    ironGradient.addColorStop(0, topColor);
    ironGradient.addColorStop(0.5, midColor);
    ironGradient.addColorStop(1, botColor);

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(240, 460);
    ctx.lineTo(240, 460 - level);
    ctx.quadraticCurveTo(350, 455 - level, 460, 460 - level);
    ctx.lineTo(460, 460);
    ctx.closePath();
    ctx.fillStyle = ironGradient;
    ctx.globalAlpha = 0.92;
    ctx.fill();

    const glowGradient = ctx.createRadialGradient(350, 455 - level / 2, 0, 350, 455 - level / 2, 100);
    glowGradient.addColorStop(0, 'rgba(255, 200, 100, 0.3)');
    glowGradient.addColorStop(1, 'rgba(255, 200, 100, 0)');
    ctx.fillStyle = glowGradient;
    ctx.globalAlpha = 1;
    ctx.fillRect(240, 400 - level, 220, 80);

    const time = Date.now() / 1000;
    for (let i = 0; i < 6; i++) {
        const sparkleX = 260 + Math.sin(time + i) * 90 + i * 20;
        const sparkleY = 450 - level / 2 + Math.cos(time * 2 + i * 0.5) * 6;
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(sparkleX, sparkleY, 2, 0, Math.PI * 2);
        ctx.fill();
    }

    ctx.restore();
}

function drawAirBellows() {
    const baseX = 530;
    const baseY = 330;

    ctx.fillStyle = '#5a4a3a';
    ctx.fillRect(baseX - 12, baseY - 70, 24, 140);

    const speed = 200 + state.airFlow * 3;
    const oscillation = state.isSimulating ? Math.sin(Date.now() / speed) * (12 + state.airFlow * 0.2) : 0;
    const bellowsWidth = 70 + oscillation;

    const bellowsGradient = ctx.createLinearGradient(baseX, baseY - 40, baseX + bellowsWidth, baseY + 40);
    bellowsGradient.addColorStop(0, '#8b7355');
    bellowsGradient.addColorStop(0.5, '#b08860');
    bellowsGradient.addColorStop(1, '#8b7355');

    ctx.fillStyle = bellowsGradient;
    ctx.beginPath();
    ctx.moveTo(baseX, baseY - 40);
    ctx.lineTo(baseX + bellowsWidth, baseY - 25);
    ctx.lineTo(baseX + bellowsWidth, baseY + 25);
    ctx.lineTo(baseX, baseY + 40);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = '#5a4a3a';
    ctx.lineWidth = 2;
    for (let i = 1; i < 5; i++) {
        const x = baseX + (bellowsWidth / 5) * i;
        ctx.beginPath();
        ctx.moveTo(x, baseY - 35 + i * 3);
        ctx.lineTo(x, baseY + 35 - i * 3);
        ctx.stroke();
    }

    if (state.isSimulating) {
        const windIntensity = state.airFlow / 50;
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 + windIntensity * 0.4})`;
        ctx.lineWidth = 2;
        const lineCount = Math.min(8, Math.floor(windIntensity * 3) + 2);
        for (let i = 0; i < lineCount; i++) {
            const speed2 = 25 + state.airFlow * 0.5;
            const offset = (Date.now() / speed2 + i * 13) % 90;
            ctx.beginPath();
            ctx.moveTo(baseX - offset - 12, baseY - 30 + i * (60 / lineCount));
            ctx.lineTo(baseX - offset - 35, baseY - 23 + i * (60 / lineCount));
            ctx.stroke();
        }
    }

    ctx.fillStyle = '#aaa';
    ctx.font = '11px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`风量: ${state.airFlow}`, baseX + 35, baseY + 70);
    ctx.fillText(`pO₂: ${state.oxygenPartialPressure}/${state.pO2Effective}`, baseX + 35, baseY + 85);
}

function drawFlameParticles() {
    state.particles.forEach(p => {
        const gradient = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.size);
        gradient.addColorStop(0, `rgba(255, 255, 220, ${p.life})`);
        gradient.addColorStop(0.5, `rgba(255, 180, 80, ${p.life * 0.85})`);
        gradient.addColorStop(0.7, `rgba(255, 100, 40, ${p.life * 0.6})`);
        gradient.addColorStop(1, `rgba(255, 50, 0, 0)`);

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });
}

function drawCarburizationIndicator() {
    if (state.carbonContent <= 0.05) return;

    const barX = 35;
    const barY = 140;
    const barWidth = 18;
    const barHeight = 310;

    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(barX - 2, barY - 2, barWidth + 4, barHeight + 4);

    ctx.fillStyle = '#222';
    ctx.fillRect(barX, barY, barWidth, barHeight);

    const fillRatio = state.carbonContent / 4.3;
    const fillHeight = fillRatio * barHeight;

    let fillColor;
    if (state.carbonContent > 2.0) {
        fillColor = '#ff6b6b';
    } else if (state.carbonContent > 0.6) {
        fillColor = '#ff9ff3';
    } else {
        fillColor = '#4ecdc4';
    }

    const fillGradient = ctx.createLinearGradient(barX, barY + barHeight - fillHeight, barX, barY + barHeight);
    fillGradient.addColorStop(0, fillColor);
    fillGradient.addColorStop(1, adjustColor(fillColor, -40));

    ctx.fillStyle = fillGradient;
    ctx.fillRect(barX, barY + barHeight - fillHeight, barWidth, fillHeight);

    ctx.strokeStyle = '#666';
    ctx.lineWidth = 1;
    ctx.strokeRect(barX, barY, barWidth, barHeight);

    const thresholds = [
        { val: 0.1, label: '低碳' },
        { val: 0.6, label: '中碳' },
        { val: 2.0, label: '高碳' },
        { val: 3.5, label: '铸铁' }
    ];
    thresholds.forEach(t => {
        const y = barY + barHeight - (t.val / 4.3) * barHeight;
        ctx.strokeStyle = 'rgba(255,255,255,0.4)';
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 2]);
        ctx.beginPath();
        ctx.moveTo(barX, y);
        ctx.lineTo(barX + barWidth, y);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = '#999';
        ctx.font = '9px Arial';
        ctx.textAlign = 'left';
        ctx.fillText(t.label, barX + barWidth + 4, y + 3);
    });

    ctx.save();
    ctx.translate(barX - 5, barY + barHeight / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#bbb';
    ctx.font = 'bold 11px Arial';
    ctx.textAlign = 'center';
    ctx.fillText(`含碳量 ${state.carbonContent}%C`, 0, 0);
    ctx.restore();
}

function adjustColor(hex, amount) {
    const num = parseInt(hex.slice(1), 16);
    const r = Math.max(0, Math.min(255, (num >> 16) + amount));
    const g = Math.max(0, Math.min(255, ((num >> 8) & 0x00FF) + amount));
    const b = Math.max(0, Math.min(255, (num & 0x0000FF) + amount));
    return `rgb(${r}, ${g}, ${b})`;
}

function drawFurnaceDetails() {
    ctx.fillStyle = '#ffd700';
    ctx.font = 'bold 16px Arial';
    ctx.textAlign = 'center';
    ctx.fillText('古代冶铁炉 (高炉剖面)', 350, 50);

    ctx.fillStyle = '#aaa';
    ctx.font = '12px Arial';
    ctx.fillText(`木炭: ${(state.charcoalRatio * 100).toFixed(0)}%`, 95, 280);

    const charcoalBarHeight = state.charcoalRatio * 110;
    const bgGradient = ctx.createLinearGradient(70, 290, 70, 290 + 110);
    bgGradient.addColorStop(0, '#1a1008');
    bgGradient.addColorStop(1, '#3d2914');
    ctx.fillStyle = bgGradient;
    ctx.fillRect(70, 290 + (110 - charcoalBarHeight), 25, charcoalBarHeight);
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2;
    ctx.strokeRect(70, 290, 25, 110);

    for (let i = 0; i < 3; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.2 - i * 0.05})`;
        ctx.beginPath();
        ctx.arc(
            82 + Math.random() * 2,
            300 + (110 - charcoalBarHeight) + i * 25 + Math.random() * 20,
            1 + Math.random() * 1.5,
            0, Math.PI * 2
        );
        ctx.fill();
    }

    if (state.combustionRate > 0) {
        ctx.fillStyle = '#ff8844';
        ctx.font = '11px Arial';
        ctx.fillText(`燃烧速率: ${state.combustionRate}`, 350, 510);
        ctx.fillText(`还原效率: ${Math.round(state.reductionEfficiency * 100)}% | 透气性: ${state.permeability}`, 350, 526);
        ctx.fillText(`含碳量: ${state.carbonContent}%C | ${state.ironGrade}`, 350, 542);
    }

    ctx.fillStyle = '#777';
    ctx.font = '9px Arial';
    ctx.fillText('风口', 175, 325);
}

function drawCurveChart() {
    const cCtx = curveCtx;
    const w = curveCanvas.width;
    const h = curveCanvas.height;

    cCtx.fillStyle = '#1a1a2e';
    cCtx.fillRect(0, 0, w, h);

    const margin = { top: 40, right: 110, bottom: 50, left: 75 };
    const chartW = w - margin.left - margin.right;
    const chartH = h - margin.top - margin.bottom;

    cCtx.strokeStyle = 'rgba(255,255,255,0.08)';
    cCtx.lineWidth = 1;
    for (let i = 0; i <= 5; i++) {
        const y = margin.top + (chartH / 5) * i;
        cCtx.beginPath();
        cCtx.moveTo(margin.left, y);
        cCtx.lineTo(margin.left + chartW, y);
        cCtx.stroke();

        cCtx.fillStyle = '#666';
        cCtx.font = '10px Arial';
        cCtx.textAlign = 'right';
        const tempVal = 2000 - i * 400;
        cCtx.fillText(`${tempVal}°C`, margin.left - 8, y + 4);
    }

    for (let i = 1; i <= 4; i++) {
        const x = margin.left + (chartW / 4) * i;
        cCtx.strokeStyle = 'rgba(255,255,255,0.05)';
        cCtx.beginPath();
        cCtx.moveTo(x, margin.top);
        cCtx.lineTo(x, margin.top + chartH);
        cCtx.stroke();
    }

    cCtx.fillStyle = '#ffd700';
    cCtx.font = 'bold 14px Arial';
    cCtx.textAlign = 'center';
    cCtx.fillText('炉温 · 含碳量 · 燃烧速率 时序曲线（后端temp_curves表）', w / 2, 22);

    const data = state.curveData;
    if (!data || data.length < 2) {
        cCtx.fillStyle = '#555';
        cCtx.font = '14px Arial';
        cCtx.textAlign = 'center';
        cCtx.fillText('开始模拟后将显示实时时序曲线（数据自动存储于后端temp_curves表）', w / 2, h / 2);
        return;
    }

    const tempMin = 0;
    const tempMax = 2000;
    const carbonMax = 5.0;
    const rateMax = 2.0;

    const tempPoints = [];
    const carbonPoints = [];
    const ratePoints = [];

    data.forEach((entry, i) => {
        const x = margin.left + (i / (data.length - 1)) * chartW;
        const tempY = margin.top + chartH - ((entry.furnaceTemp - tempMin) / (tempMax - tempMin)) * chartH;
        const carbonY = margin.top + chartH - (entry.carbonContent / carbonMax) * chartH;
        const rateY = margin.top + chartH - ((entry.combustionRate || 0) / rateMax) * chartH;
        tempPoints.push({ x, y: tempY });
        carbonPoints.push({ x, y: carbonY });
        ratePoints.push({ x, y: rateY });
    });

    cCtx.strokeStyle = '#ff6b6b';
    cCtx.lineWidth = 2.5;
    cCtx.beginPath();
    tempPoints.forEach((p, i) => {
        if (i === 0) cCtx.moveTo(p.x, p.y);
        else cCtx.lineTo(p.x, p.y);
    });
    cCtx.stroke();

    cCtx.strokeStyle = '#ff9ff3';
    cCtx.lineWidth = 2;
    cCtx.setLineDash([5, 3]);
    cCtx.beginPath();
    carbonPoints.forEach((p, i) => {
        if (i === 0) cCtx.moveTo(p.x, p.y);
        else cCtx.lineTo(p.x, p.y);
    });
    cCtx.stroke();
    cCtx.setLineDash([]);

    cCtx.strokeStyle = '#4ecdc4';
    cCtx.lineWidth = 1.5;
    cCtx.setLineDash([3, 3]);
    cCtx.beginPath();
    ratePoints.forEach((p, i) => {
        if (i === 0) cCtx.moveTo(p.x, p.y);
        else cCtx.lineTo(p.x, p.y);
    });
    cCtx.stroke();
    cCtx.setLineDash([]);

    const legendX = margin.left + chartW + 12;
    cCtx.fillStyle = '#ff6b6b';
    cCtx.fillRect(legendX, margin.top, 14, 14);
    cCtx.fillStyle = '#ddd';
    cCtx.font = '11px Arial';
    cCtx.textAlign = 'left';
    cCtx.fillText('炉温 (°C)', legendX + 20, margin.top + 11);

    cCtx.fillStyle = '#ff9ff3';
    cCtx.fillRect(legendX, margin.top + 24, 14, 14);
    cCtx.fillStyle = '#ddd';
    cCtx.fillText('含碳量 (%)', legendX + 20, margin.top + 35);

    cCtx.fillStyle = '#4ecdc4';
    cCtx.fillRect(legendX, margin.top + 48, 14, 14);
    cCtx.fillStyle = '#ddd';
    cCtx.fillText('燃烧速率', legendX + 20, margin.top + 59);

    const lastEntry = data[data.length - 1];
    cCtx.fillStyle = '#aaa';
    cCtx.font = '10px Arial';
    cCtx.textAlign = 'right';
    cCtx.fillText(
        `最新数据: ${lastEntry.furnaceTemp}°C / ${lastEntry.carbonContent}%C / rate=${lastEntry.combustionRate}`,
        margin.left + chartW, h - 28
    );
    cCtx.fillText(
        `pO₂=${lastEntry.oxygenPartialPressure} atm / 有效pO₂=${lastEntry.pO2Effective} atm`,
        margin.left + chartW, h - 13
    );

    cCtx.fillStyle = '#888';
    cCtx.font = '10px Arial';
    cCtx.textAlign = 'center';
    cCtx.fillText('时间 →', margin.left + chartW / 2, h - 5);
}

function showParamModal() {
    document.getElementById('paramModal').classList.add('show');
    document.getElementById('paramName').value = '';
    document.getElementById('paramName').focus();
}

function hideParamModal() {
    document.getElementById('paramModal').classList.remove('show');
}

async function saveParam() {
    const name = document.getElementById('paramName').value.trim();
    if (!name) return;

    try {
        const response = await fetch('http://localhost:3000/api/params', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                name,
                charcoalRatio: state.charcoalRatio,
                airFlow: state.airFlow
            })
        });

        const result = await response.json();
        state.currentParamId = result.id;
        hideParamModal();
        loadParamHistory();
    } catch (error) {
        console.error('Save param error:', error);
    }
}

async function loadParamHistory() {
    try {
        const response = await fetch('http://localhost:3000/api/params');
        const params = await response.json();

        const container = document.getElementById('paramHistory');
        container.innerHTML = params.map(p => `
            <div class="history-item" data-id="${p.id}" data-charcoal="${p.charcoal_ratio}" data-air="${p.air_flow}">
                <div>
                    <div class="name">${p.name}</div>
                    <div class="values">木炭:${(p.charcoal_ratio * 100).toFixed(0)}% 风量:${p.air_flow}</div>
                </div>
                <button class="delete-btn" data-id="${p.id}">删除</button>
            </div>
        `).join('');

        container.querySelectorAll('.history-item').forEach(item => {
            item.addEventListener('click', (e) => {
                if (e.target.classList.contains('delete-btn')) {
                    deleteParam(e.target.dataset.id);
                } else {
                    applyParam(item.dataset);
                }
            });
        });
    } catch (error) {
        console.error('Load params error:', error);
    }
}

function applyParam(data) {
    state.charcoalRatio = parseFloat(data.charcoal);
    state.airFlow = parseFloat(data.air);
    state.currentParamId = parseInt(data.id);

    charcoalRatioSlider.value = state.charcoalRatio;
    charcoalRatioInput.value = state.charcoalRatio.toFixed(2);
    charcoalValue.textContent = state.charcoalRatio.toFixed(2);
    airFlowSlider.value = state.airFlow;
    airFlowInput.value = state.airFlow;
    airFlowValue.textContent = state.airFlow;

    if (state.isSimulating) {
        calculateSmelting();
        loadSitesCompare();
    }
}

async function deleteParam(id) {
    try {
        await fetch(`http://localhost:3000/api/params/${id}`, {
            method: 'DELETE'
        });
        loadParamHistory();
        if (state.currentParamId == id) {
            state.currentParamId = null;
        }
    } catch (error) {
        console.error('Delete param error:', error);
    }
}

async function takeSnapshot() {
    if (!state.isSimulating) {
        alert('请先开始模拟！');
        return;
    }

    try {
        await fetch('http://localhost:3000/api/snapshots', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                processParamId: state.currentParamId,
                charcoalRatio: state.charcoalRatio,
                airFlow: state.airFlow,
                furnaceTemp: state.furnaceTemp,
                ironProduction: state.ironProduction,
                carbonContent: state.carbonContent,
                ironGrade: state.ironGrade,
                tempDistribution: state.tempDistribution,
                zoneTemps: state.zoneTemps,
                ironMoltenLevel: state.ironMoltenLevel,
                combustionRate: state.combustionRate,
                oxygenPartialPressure: state.oxygenPartialPressure,
                pO2Effective: state.pO2Effective,
                carburizationRate: state.carburizationRate,
                reductionEfficiency: state.reductionEfficiency,
                permeability: state.permeability,
                effectiveAirFlow: state.charcoalRatio > 0.5
                    ? state.airFlow * Math.max(0.4, 1 - (state.charcoalRatio - 0.5) * 2)
                    : state.airFlow,
                qFuel: state.combustionRate * 80000,
                qLoss: 3000 + state.airFlow * state.airFlow * 3,
                netHeat: Math.max(0, state.combustionRate * 80000 - (3000 + state.airFlow * state.airFlow * 3))
            })
        });
        loadSnapshotHistory();
        loadCurveData();
    } catch (error) {
        console.error('Snapshot error:', error);
    }
}

async function loadSnapshotHistory() {
    try {
        const response = await fetch('http://localhost:3000/api/snapshots');
        const snapshots = await response.json();

        const container = document.getElementById('snapshotHistory');
        container.innerHTML = snapshots.map(s => `
            <div class="history-item">
                <div>
                    <div class="name">${new Date(s.timestamp).toLocaleString()}</div>
                    <div class="values">温度:${s.furnace_temperature}°C 产量:${s.iron_production}kg/h 含碳:${s.carbon_content}%C ${s.iron_grade} pO₂:${s.oxygen_partial_pressure}/${s.p_o2_effective}</div>
                </div>
            </div>
        `).join('');
    } catch (error) {
        console.error('Load snapshots error:', error);
    }
}

init();
