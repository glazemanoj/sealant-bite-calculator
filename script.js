/* ═══════════════════════════════════════════════════════════════
   STRUCTURAL SEALANT BITE CALCULATOR — LOGIC
   Standards: IS 875 Part 3 (2015) wind load · ETAG 002 sealant bite
   ═══════════════════════════════════════════════════════════════ */

'use strict';

/* ══════════════════════════════════════════════════════════════
   DATA TABLES
══════════════════════════════════════════════════════════════ */

/** Basic wind speed Vb (m/s) by country and city — IS 875 Part 3 (2015) */
const CITIES = {
  'India': {
    'Ahmedabad':      44,
    'Bengaluru':      33,
    'Bhopal':         44,
    'Bhubaneswar':    50,
    'Chandigarh':     47,
    'Chennai':        50,
    'Coimbatore':     39,
    'Delhi':          47,
    'Hyderabad':      44,
    'Indore':         44,
    'Jaipur':         47,
    'Kochi':          39,
    'Kolkata':        50,
    'Lucknow':        47,
    'Mumbai':         44,
    'Nagpur':         44,
    'Patna':          47,
    'Pune':           39,
    'Surat':          44,
    'Visakhapatnam':  50
  },
  'Sri Lanka': {
    'Colombo':        33,
    'Galle':          33,
    'Jaffna':         33,
    'Kandy':          28,
    'Trincomalee':    33
  }
};

/**
 * k2 factor table — IS 875 Part 3 (2015), Table 2
 * Columns: [ height(m), Cat-I, Cat-II, Cat-III, Cat-IV ]
 */
const K2_TABLE = [
  [10,   1.05, 1.00, 0.91, 0.80],
  [15,   1.09, 1.05, 0.97, 0.80],
  [20,   1.12, 1.07, 1.01, 0.80],
  [30,   1.15, 1.12, 1.06, 0.97],
  [50,   1.20, 1.17, 1.12, 1.10],
  [100,  1.26, 1.24, 1.19, 1.17],
  [150,  1.30, 1.28, 1.23, 1.21],
  [200,  1.32, 1.30, 1.25, 1.24],
  [250,  1.34, 1.32, 1.28, 1.26],
  [300,  1.35, 1.34, 1.30, 1.28],
  [350,  1.37, 1.36, 1.32, 1.30],
  [500,  1.37, 1.36, 1.32, 1.30]
];

/**
 * Structural sealant database
 * sigma: allowable tensile stress (N/mm² = MPa)
 * tau:   allowable shear stress (N/mm² = MPa)
 */
const SEALANTS = {
  'Dow (Dowsil)': [
    { name: '993 Structural Glazing Sealant', sigma: 0.138, tau: 0.100 },
    { name: '995 Silicone Structural Sealant', sigma: 0.140, tau: 0.105 }
  ],
  'Sika': [
    { name: 'SikaSil SG-500', sigma: 0.140, tau: 0.100 },
    { name: 'SikaSil SG-20',  sigma: 0.120, tau: 0.090 }
  ],
  'H.B. Fuller': [
    { name: 'Arbo 1000 SSG', sigma: 0.140, tau: 0.100 }
  ],
  'GE / Momentive': [
    { name: 'SS4000 Structural Sealant', sigma: 0.138, tau: 0.100 }
  ]
};

/* Last computed result (used for PDF) */
let lastResult = null;

/* ══════════════════════════════════════════════════════════════
   PAGE INIT
══════════════════════════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', () => {
  // Set today's date
  document.getElementById('calcDate').value = new Date().toISOString().slice(0, 10);
});

/* ══════════════════════════════════════════════════════════════
   DROPDOWN HANDLERS
══════════════════════════════════════════════════════════════ */

function onCountryChange() {
  const country = document.getElementById('country').value;
  const citySelect = document.getElementById('city');
  const windBox = document.getElementById('windSpeedBox');

  citySelect.innerHTML = '<option value="">— Select City —</option>';
  windBox.style.display = 'none';

  if (!country) {
    citySelect.disabled = true;
    return;
  }

  citySelect.disabled = false;
  const cities = Object.keys(CITIES[country]).sort();
  cities.forEach(city => {
    const opt = document.createElement('option');
    opt.value = city;
    opt.textContent = city;
    citySelect.appendChild(opt);
  });
  clearError('country');
}

function onCityChange() {
  const country = document.getElementById('country').value;
  const city = document.getElementById('city').value;
  const windBox = document.getElementById('windSpeedBox');
  const windText = document.getElementById('windSpeedText');

  if (country && city) {
    const Vb = CITIES[country][city];
    windText.textContent =
      `Basic wind speed for ${city}: Vb = ${Vb} m/s  (IS 875 Part 3, 2015)`;
    windBox.style.display = 'flex';
    clearError('city');
  } else {
    windBox.style.display = 'none';
  }
}

function onThicknessChange() {
  const sel = document.getElementById('glassThickness').value;
  const grp = document.getElementById('customThicknessGroup');
  grp.style.display = (sel === 'custom') ? 'flex' : 'none';
  clearError('thickness');
  clearError('customThickness');
}

function onBrandChange() {
  const brand = document.getElementById('sealantBrand').value;
  const productSelect = document.getElementById('sealantProduct');
  const propsRow = document.getElementById('sealantPropsRow');

  productSelect.innerHTML = '<option value="">— Select Product —</option>';
  propsRow.style.display = 'none';
  document.getElementById('sigmaValue').textContent = '—';
  document.getElementById('tauValue').textContent = '—';

  if (!brand) {
    productSelect.disabled = true;
    return;
  }

  productSelect.disabled = false;
  SEALANTS[brand].forEach((s, i) => {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = s.name;
    productSelect.appendChild(opt);
  });
  clearError('brand');
}

function onProductChange() {
  const brand = document.getElementById('sealantBrand').value;
  const idx = document.getElementById('sealantProduct').value;
  const propsRow = document.getElementById('sealantPropsRow');

  if (brand && idx !== '') {
    const s = SEALANTS[brand][parseInt(idx)];
    document.getElementById('sigmaValue').textContent = s.sigma.toFixed(3);
    document.getElementById('tauValue').textContent = s.tau.toFixed(3);
    propsRow.style.display = 'grid';
    clearError('product');
  } else {
    propsRow.style.display = 'none';
  }
}

/* ══════════════════════════════════════════════════════════════
   VALIDATION
══════════════════════════════════════════════════════════════ */

function setError(field, msg) {
  const el = document.getElementById('err-' + field);
  const inp = document.getElementById(field === 'width' ? 'panelWidth'
    : field === 'height' ? 'panelHeight'
    : field === 'floors' ? 'numFloors'
    : field === 'thickness' ? 'glassThickness'
    : field === 'customThickness' ? 'customThickness'
    : field === 'brand' ? 'sealantBrand'
    : field === 'product' ? 'sealantProduct'
    : field);
  if (el) el.textContent = msg;
  if (inp) inp.classList.add('error');
}

function clearError(field) {
  const el = document.getElementById('err-' + field);
  const inp = document.getElementById(field === 'width' ? 'panelWidth'
    : field === 'height' ? 'panelHeight'
    : field === 'floors' ? 'numFloors'
    : field === 'thickness' ? 'glassThickness'
    : field === 'customThickness' ? 'customThickness'
    : field === 'brand' ? 'sealantBrand'
    : field === 'product' ? 'sealantProduct'
    : field);
  if (el) el.textContent = '';
  if (inp) inp.classList.remove('error');
}

function validateInputs() {
  let ok = true;
  const errors = [];

  const country = document.getElementById('country').value;
  const city    = document.getElementById('city').value;
  const W       = parseFloat(document.getElementById('panelWidth').value);
  const H       = parseFloat(document.getElementById('panelHeight').value);
  const floors  = parseInt(document.getElementById('numFloors').value);
  const thkSel  = document.getElementById('glassThickness').value;
  const brand   = document.getElementById('sealantBrand').value;
  const prod    = document.getElementById('sealantProduct').value;

  if (!country) { setError('country', 'Please select a country.'); errors.push('Country'); ok = false; } else clearError('country');
  if (!city)    { setError('city',    'Please select a city.');    errors.push('City');    ok = false; } else clearError('city');

  if (isNaN(W) || W < 0.3 || W > 4.0) {
    setError('width', 'Enter a width between 0.3 m and 4.0 m.');
    errors.push('Panel Width'); ok = false;
  } else clearError('width');

  if (isNaN(H) || H < 0.3 || H > 6.0) {
    setError('height', 'Enter a height between 0.3 m and 6.0 m.');
    errors.push('Panel Height'); ok = false;
  } else clearError('height');

  if (isNaN(floors) || floors < 1 || floors > 80) {
    setError('floors', 'Enter a floor number between 1 and 80.');
    errors.push('Number of Floors'); ok = false;
  } else clearError('floors');

  if (!thkSel) {
    setError('thickness', 'Please select a glass thickness.');
    errors.push('Glass Thickness'); ok = false;
  } else {
    clearError('thickness');
    if (thkSel === 'custom') {
      const ct = parseFloat(document.getElementById('customThickness').value);
      if (isNaN(ct) || ct < 4 || ct > 60) {
        setError('customThickness', 'Enter a thickness between 4 mm and 60 mm.');
        errors.push('Custom Thickness'); ok = false;
      } else clearError('customThickness');
    }
  }

  if (!brand) { setError('brand',   'Please select a sealant brand.');   errors.push('Sealant Brand');   ok = false; } else clearError('brand');
  if (prod === '') { setError('product', 'Please select a sealant product.'); errors.push('Sealant Product'); ok = false; } else clearError('product');

  const summaryEl = document.getElementById('validationSummary');
  if (!ok) {
    summaryEl.style.display = 'block';
    summaryEl.textContent = 'Please fix the following: ' + errors.join(', ') + '.';
  } else {
    summaryEl.style.display = 'none';
  }

  return ok;
}

/* ══════════════════════════════════════════════════════════════
   CALCULATION HELPERS
══════════════════════════════════════════════════════════════ */

/**
 * Get k2 factor using linear interpolation between table rows.
 * @param {number} height - installation height in metres
 * @param {number} cat    - terrain category (1, 2, 3, or 4)
 */
function getK2(height, cat) {
  const col = cat; // Cat 1 → index 1, Cat 2 → index 2, etc.
  const h = Math.max(height, 10); // minimum 10 m per IS 875

  if (h <= K2_TABLE[0][0]) return K2_TABLE[0][col];
  if (h >= K2_TABLE[K2_TABLE.length - 1][0]) return K2_TABLE[K2_TABLE.length - 1][col];

  for (let i = 0; i < K2_TABLE.length - 1; i++) {
    const h1 = K2_TABLE[i][0],     v1 = K2_TABLE[i][col];
    const h2 = K2_TABLE[i + 1][0], v2 = K2_TABLE[i + 1][col];
    if (h >= h1 && h <= h2) {
      return v1 + (v2 - v1) * (h - h1) / (h2 - h1);
    }
  }
  return K2_TABLE[K2_TABLE.length - 1][col];
}

/** Round up to nearest 0.5 */
function roundHalf(x) {
  return Math.ceil(x * 2) / 2;
}

/* ══════════════════════════════════════════════════════════════
   MAIN CALCULATION
══════════════════════════════════════════════════════════════ */

function calculate() {
  if (!validateInputs()) return;

  /* ── Gather Inputs ── */
  const country    = document.getElementById('country').value;
  const city       = document.getElementById('city').value;
  const terrainCat = parseInt(document.getElementById('terrainCat').value);
  const W          = parseFloat(document.getElementById('panelWidth').value);   // m
  const H          = parseFloat(document.getElementById('panelHeight').value);  // m
  const floors     = parseInt(document.getElementById('numFloors').value);
  const glassThkSel = document.getElementById('glassThickness').value;
  const thk_mm = glassThkSel === 'custom'
    ? parseFloat(document.getElementById('customThickness').value)
    : parseFloat(glassThkSel);
  const glassMult  = parseFloat(document.getElementById('glassType').value);  // 1.0 / 1.1 / 1.2
  const glassTypeLabel = document.getElementById('glassType').options[document.getElementById('glassType').selectedIndex].text;
  const brand      = document.getElementById('sealantBrand').value;
  const prodIdx    = parseInt(document.getElementById('sealantProduct').value);
  const sealant    = SEALANTS[brand][prodIdx];
  const bondConfig = document.querySelector('input[name="bondConfig"]:checked').value; // '4' or '2'

  /* ── Project Info ── */
  const projectName  = document.getElementById('projectName').value || '—';
  const engineerName = document.getElementById('engineerName').value || '—';
  const companyName  = document.getElementById('companyName').value || '—';
  const calcDate     = document.getElementById('calcDate').value || new Date().toISOString().slice(0,10);

  /* ══ STEP 1: Wind Speed ══ */
  const Vb     = CITIES[country][city];         // m/s
  const k1     = 1.0;                           // 50-year return period, normal buildings
  const k3     = 1.0;                           // flat topography assumed
  const instH  = floors * 3.5;                 // installation height, m
  const k2     = getK2(instH, terrainCat);
  const Vz     = Vb * k1 * k2 * k3;            // design wind speed, m/s

  /* ══ STEP 2: Wind Pressure ══ */
  const pz       = 0.6 * Vz * Vz;              // N/m²  (basic wind pressure)
  const pz_kPa   = pz / 1000;                  // kPa

  // Pressure coefficients per IS 875 Part 3 for cladding:
  // External pressure: Cpe = +1.0 (pressure), suction Cpe = -1.3
  // Internal: Cpi = ±0.5 (partially permeable building)
  // Governing (suction + internal positive): (1.3 + 0.5) = 1.8
  const Cp_factor  = 1.8;
  const p_design   = pz * Cp_factor;           // N/m²  (design wind pressure)
  const p_design_kPa = p_design / 1000;        // kPa

  /* ══ STEP 3: Dead Load (Glass Weight) ══ */
  const thk_m    = thk_mm / 1000;
  const rho      = 2500;                        // kg/m³, glass density
  const mass     = W * H * thk_m * rho * glassMult;   // kg
  const weightN  = mass * 9.81;                 // N
  const weightkN = weightN / 1000;              // kN

  /* ══ STEP 4: Sealant Bite Width ══ */
  const sigma = sealant.sigma;  // N/mm² allowable tensile
  const tau   = sealant.tau;    // N/mm² allowable shear

  // Shorter span for wind load distribution
  const a = Math.min(W, H);     // m — shorter panel dimension

  // Wind load: force per unit length on sealant (N/mm)
  // 4-sided: tributary span = a/2;  2-sided: full span a
  const divisor   = (bondConfig === '4') ? 2 : 1;
  const F_wind_Nm = p_design * (a / divisor);  // N/m
  const F_wind_Nmm = F_wind_Nm / 1000;         // N/mm

  // Bite width for wind (tensile)
  const bs_wind_raw = F_wind_Nmm / sigma;      // mm

  // Dead load: force per unit length on vertical sealant edges (shear)
  // Both vertical edges carry equal share → divide by (2 × H × 1000)
  const F_dead_Nmm = weightN / (2 * H * 1000); // N/mm
  const bs_dead_raw = F_dead_Nmm / tau;         // mm

  // Governing bite width (before minimum)
  const bs_raw = Math.max(bs_wind_raw, bs_dead_raw);

  // Apply 6 mm minimum (ETAG 002) and round up to nearest 0.5 mm
  const bs_min   = 6.0;
  const bs_final = roundHalf(Math.max(bs_raw, bs_min));

  /* ══ STEP 5: Bite Depth ══ */
  // Minimum depth = bite width (ratio 1:1), maximum = 3× bite width (ratio 1:3)
  let e = Math.max(bs_final, 6.0);
  const ratioMax = 3;
  const ratioOk  = e <= bs_final * ratioMax;
  if (!ratioOk) e = bs_final * ratioMax;

  /* ══ STATUS / COLOR CODE ══ */
  let statusLabel, statusClass;
  if (bs_final < 6) {
    statusLabel = '⚠ Below minimum — raised to 6 mm minimum';
    statusClass = 'state-red';
  } else if (bs_final <= 20) {
    statusLabel = '✔ Acceptable — within standard range (6 – 20 mm)';
    statusClass = 'state-green';
  } else if (bs_final <= 30) {
    statusLabel = '⚠ High value — consider reviewing panel size or sealant grade';
    statusClass = 'state-orange';
  } else {
    statusLabel = '✗ Exceeds practical limit (>30 mm) — panel redesign required';
    statusClass = 'state-red';
  }

  /* ══ Store result for PDF ══ */
  lastResult = {
    projectName, engineerName, companyName, calcDate,
    country, city, terrainCat, instH,
    W, H, floors, thk_mm, glassTypeLabel, glassMult,
    brand, productName: sealant.name, sigma, tau,
    bondConfig,
    Vb, k2, Vz, pz_kPa, p_design_kPa,
    mass, weightkN,
    bs_wind: bs_wind_raw, bs_dead: bs_dead_raw,
    bs_final, e,
    statusLabel, statusClass,
    ratioOk
  };

  /* ══ Render Results ══ */
  renderResults(lastResult);

  /* ══ Show results section ══ */
  document.getElementById('resultsSection').style.display = 'block';

  // Scroll into view
  setTimeout(() => {
    document.getElementById('resultsSection').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, 100);
}

/* ══════════════════════════════════════════════════════════════
   RENDER RESULTS
══════════════════════════════════════════════════════════════ */

function renderResults(r) {
  /* Project summary */
  document.getElementById('resultProjectSummary').innerHTML =
    `<strong>Project:</strong> ${r.projectName} &nbsp;|&nbsp;
     <strong>Engineer:</strong> ${r.engineerName} &nbsp;|&nbsp;
     <strong>Company:</strong> ${r.companyName} &nbsp;|&nbsp;
     <strong>Date:</strong> ${formatDate(r.calcDate)}`;

  /* Wind analysis */
  document.getElementById('res-Vb').textContent       = r.Vb.toFixed(0);
  document.getElementById('res-k2').textContent       = r.k2.toFixed(3);
  document.getElementById('res-Vz').textContent       = r.Vz.toFixed(2);
  document.getElementById('res-pz').textContent       = r.pz_kPa.toFixed(3);
  document.getElementById('res-pDesign').textContent  = r.p_design_kPa.toFixed(3);

  /* Dead load */
  document.getElementById('res-glassMass').textContent   = r.mass.toFixed(2);
  document.getElementById('res-glassWeight').textContent = r.weightkN.toFixed(4);
  document.getElementById('res-height').textContent      = r.instH.toFixed(1);

  /* Bite results */
  document.getElementById('res-bsWind').textContent = r.bs_wind.toFixed(2);
  document.getElementById('res-bsDead').textContent = r.bs_dead.toFixed(2);

  /* Governing */
  const govCard = document.getElementById('governingCard');
  govCard.className = 'result-card governing ' + r.statusClass;
  document.getElementById('res-governing').textContent = r.bs_final.toFixed(1) + ' mm';
  document.getElementById('res-status').textContent    = r.statusLabel;

  /* Bite depth */
  document.getElementById('res-biteDepth').textContent = r.e.toFixed(1);
  document.getElementById('res-ratio').textContent =
    r.bs_final.toFixed(1) + ' : ' + r.e.toFixed(1);
  document.getElementById('res-ratioStatus').textContent =
    r.ratioOk ? '✔ Acceptable (1:1 to 1:3)' : '⚠ Adjusted to maximum 1:3 ratio';

  /* Draw diagram */
  drawDiagram(r.bs_final, r.e);

  /* Input summary table */
  renderInputSummary(r);
}

/* ══════════════════════════════════════════════════════════════
   SVG CROSS-SECTION DIAGRAM
══════════════════════════════════════════════════════════════ */

function drawDiagram(bs_mm, e_mm) {
  const svg = document.getElementById('sealantDiagram');
  const W = 520, H = 310;

  // Scale sealant: max visual width 180px for 30mm, max height 70px for 20mm
  const bsScale = Math.min(180, bs_mm * 6);
  const eScale  = Math.min(70,  e_mm * 3.5);

  // Layout positions
  const frameH = 85;          // frame block height
  const glassH = 70;          // glass block height
  const sealY  = frameH;      // sealant starts where frame ends
  const sealH  = Math.max(eScale, 20);  // visual sealant height (= bite depth)
  const glassY = sealY + sealH;
  const totalH = glassY + glassH + 40;

  const cx = W / 2;           // centre x
  const sealX = cx - bsScale / 2;  // sealant left edge

  svg.setAttribute('viewBox', `0 0 ${W} ${totalH}`);

  svg.innerHTML = `
    <defs>
      <pattern id="hatch" patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="6" stroke="#90A4AE" stroke-width="1"/>
      </pattern>
      <marker id="arrow-right" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
        <path d="M0,0 L8,3 L0,6 Z" fill="#1565C0"/>
      </marker>
      <marker id="arrow-left" markerWidth="8" markerHeight="6" refX="0" refY="3" orient="auto">
        <path d="M8,0 L0,3 L8,6 Z" fill="#1565C0"/>
      </marker>
      <marker id="arrow-down" markerWidth="6" markerHeight="8" refX="3" refY="8" orient="auto">
        <path d="M0,0 L3,8 L6,0 Z" fill="#1565C0"/>
      </marker>
      <marker id="arrow-up" markerWidth="6" markerHeight="8" refX="3" refY="0" orient="auto">
        <path d="M0,8 L3,0 L6,8 Z" fill="#1565C0"/>
      </marker>
    </defs>

    <!-- Background -->
    <rect x="0" y="0" width="${W}" height="${totalH}" fill="#FAFBFD" rx="6"/>

    <!-- FRAME block -->
    <rect x="0" y="0" width="${W}" height="${frameH}" fill="#78909C" rx="0"/>
    <rect x="0" y="0" width="${W}" height="${frameH}" fill="url(#hatch)" opacity="0.3" rx="0"/>
    <text x="${cx}" y="${frameH/2 - 6}" text-anchor="middle" fill="white"
          font-family="'Segoe UI',sans-serif" font-size="13" font-weight="700">ALUMINUM FRAME</text>
    <text x="${cx}" y="${frameH/2 + 12}" text-anchor="middle" fill="rgba(255,255,255,0.75)"
          font-family="'Segoe UI',sans-serif" font-size="10">(UCW Extrusion)</text>

    <!-- Frame bottom face label -->
    <line x1="${sealX - 30}" y1="${frameH}" x2="${sealX + bsScale + 30}" y2="${frameH}"
          stroke="#455A64" stroke-width="1.5" stroke-dasharray="4,3"/>
    <text x="8" y="${frameH - 4}" fill="#455A64" font-family="'Segoe UI',sans-serif" font-size="10"
          font-style="italic">Frame face</text>

    <!-- SEALANT block -->
    <rect x="${sealX}" y="${sealY}" width="${bsScale}" height="${sealH}"
          fill="#FFC107" stroke="#FF8F00" stroke-width="1.5" rx="2"/>
    <!-- Sealant label -->
    ${sealH > 28 ? `<text x="${cx}" y="${sealY + sealH/2 - 5}" text-anchor="middle" fill="#5D4037"
          font-family="'Segoe UI',sans-serif" font-size="11" font-weight="700">STRUCTURAL SEALANT</text>
    <text x="${cx}" y="${sealY + sealH/2 + 9}" text-anchor="middle" fill="#795548"
          font-family="'Segoe UI',sans-serif" font-size="9">(Silicone)</text>` : ''}

    <!-- GLASS block -->
    <rect x="0" y="${glassY}" width="${W}" height="${glassH}" fill="#BBDEFB" rx="0"/>
    <rect x="0" y="${glassY}" width="${W}" height="${glassH}" fill="#1565C0" opacity="0.08" rx="0"/>
    <text x="${cx}" y="${glassY + glassH/2 - 6}" text-anchor="middle" fill="#0D47A1"
          font-family="'Segoe UI',sans-serif" font-size="13" font-weight="700">GLASS PANE</text>
    <text x="${cx}" y="${glassY + glassH/2 + 10}" text-anchor="middle" fill="#1565C0"
          font-family="'Segoe UI',sans-serif" font-size="10">(${lastResult ? lastResult.thk_mm + ' mm' : ''})</text>

    <!-- Glass top face label -->
    <line x1="${sealX - 30}" y1="${glassY}" x2="${sealX + bsScale + 30}" y2="${glassY}"
          stroke="#0D47A1" stroke-width="1.5" stroke-dasharray="4,3"/>
    <text x="8" y="${glassY - 4}" fill="#0D47A1" font-family="'Segoe UI',sans-serif" font-size="10"
          font-style="italic">Glass face</text>

    <!-- ── BITE WIDTH dimension arrow (horizontal) ── -->
    <!-- Arrow line -->
    <line x1="${sealX + 6}" y1="${glassY + glassH + 18}"
          x2="${sealX + bsScale - 6}" y2="${glassY + glassH + 18}"
          stroke="#1565C0" stroke-width="1.5"
          marker-start="url(#arrow-left)" marker-end="url(#arrow-right)"/>
    <!-- Tick left -->
    <line x1="${sealX}" y1="${glassY + glassH + 10}"
          x2="${sealX}" y2="${glassY + glassH + 26}"
          stroke="#1565C0" stroke-width="1.5"/>
    <!-- Tick right -->
    <line x1="${sealX + bsScale}" y1="${glassY + glassH + 10}"
          x2="${sealX + bsScale}" y2="${glassY + glassH + 26}"
          stroke="#1565C0" stroke-width="1.5"/>
    <!-- Label -->
    <text x="${cx}" y="${glassY + glassH + 35}" text-anchor="middle" fill="#1565C0"
          font-family="'Segoe UI',sans-serif" font-size="11" font-weight="700">
      Bite Width (b&#x209B;) = ${bs_mm.toFixed(1)} mm
    </text>

    <!-- ── BITE DEPTH dimension arrow (vertical, right side) ── -->
    <line x1="${sealX + bsScale + 28}" y1="${frameH + 4}"
          x2="${sealX + bsScale + 28}" y2="${glassY - 4}"
          stroke="#1565C0" stroke-width="1.5"
          marker-start="url(#arrow-up)" marker-end="url(#arrow-down)"/>
    <!-- Tick top -->
    <line x1="${sealX + bsScale + 18}" y1="${frameH}"
          x2="${sealX + bsScale + 38}" y2="${frameH}"
          stroke="#1565C0" stroke-width="1.5"/>
    <!-- Tick bottom -->
    <line x1="${sealX + bsScale + 18}" y1="${glassY}"
          x2="${sealX + bsScale + 38}" y2="${glassY}"
          stroke="#1565C0" stroke-width="1.5"/>
    <!-- Bite depth label -->
    <text x="${sealX + bsScale + 48}" y="${sealY + sealH/2 + 4}" fill="#1565C0"
          font-family="'Segoe UI',sans-serif" font-size="11" font-weight="700">
      e = ${e_mm.toFixed(1)} mm
    </text>
    <text x="${sealX + bsScale + 48}" y="${sealY + sealH/2 + 18}" fill="#1565C0"
          font-family="'Segoe UI',sans-serif" font-size="9">(Bite Depth)</text>
  `;
}

/* ══════════════════════════════════════════════════════════════
   INPUT SUMMARY TABLE
══════════════════════════════════════════════════════════════ */

function renderInputSummary(r) {
  const terrainLabels = { 1: 'Cat I – Open coastal/flat', 2: 'Cat II – Open terrain', 3: 'Cat III – Suburban', 4: 'Cat IV – Dense city' };
  const bondLabel     = r.bondConfig === '4' ? '4-Sided (all edges)' : '2-Sided (top & bottom)';

  const rows = [
    ['Location',               `${r.city}, ${r.country}`],
    ['Terrain Category',       terrainLabels[r.terrainCat]],
    ['Panel Width',            `${r.W.toFixed(3)} m`],
    ['Panel Height',           `${r.H.toFixed(3)} m`],
    ['Number of Floors',       `${r.floors} floors (installation height: ${r.instH.toFixed(1)} m)`],
    ['Glass Thickness',        `${r.thk_mm} mm`],
    ['Glass Type',             r.glassTypeLabel],
    ['Sealant Brand',          r.brand],
    ['Sealant Product',        r.productName],
    ['Allowable σ<sub>des</sub>', `${r.sigma.toFixed(3)} N/mm²`],
    ['Allowable τ<sub>des</sub>', `${r.tau.toFixed(3)} N/mm²`],
    ['Bonding Configuration',  bondLabel]
  ];

  const html = `
    <div class="input-summary-title">Input Summary</div>
    <table class="input-summary-table">
      ${rows.map(([k, v]) => `<tr><td>${k}</td><td>${v}</td></tr>`).join('')}
    </table>
  `;
  document.getElementById('inputSummary').innerHTML = html;
}

/* ══════════════════════════════════════════════════════════════
   RESET
══════════════════════════════════════════════════════════════ */

function resetAll() {
  document.getElementById('resultsSection').style.display = 'none';
  document.querySelectorAll('input[type="text"], input[type="number"]').forEach(el => el.value = '');
  document.getElementById('country').value = '';
  document.getElementById('city').innerHTML = '<option value="">— Select Country First —</option>';
  document.getElementById('city').disabled = true;
  document.getElementById('windSpeedBox').style.display = 'none';
  document.getElementById('terrainCat').value = '2';
  document.getElementById('glassThickness').value = '';
  document.getElementById('glassType').value = '1.0';
  document.getElementById('customThicknessGroup').style.display = 'none';
  document.getElementById('sealantBrand').value = '';
  document.getElementById('sealantProduct').innerHTML = '<option value="">— Select Brand First —</option>';
  document.getElementById('sealantProduct').disabled = true;
  document.getElementById('sealantPropsRow').style.display = 'none';
  document.querySelector('input[name="bondConfig"][value="4"]').checked = true;
  document.getElementById('validationSummary').style.display = 'none';
  document.getElementById('calcDate').value = new Date().toISOString().slice(0, 10);
  lastResult = null;

  // Clear errors
  document.querySelectorAll('.error-msg').forEach(el => el.textContent = '');
  document.querySelectorAll('.error').forEach(el => el.classList.remove('error'));

  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ══════════════════════════════════════════════════════════════
   PDF GENERATION
══════════════════════════════════════════════════════════════ */

function downloadPDF() {
  if (!lastResult) return;
  const r = lastResult;

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  const PW = 210, PH = 297;
  const ML = 15, MR = 15, MT = 15;
  const CW = PW - ML - MR;
  let y = MT;

  const BLUE  = [21, 101, 192];
  const DBLUE = [13, 71, 161];
  const WHITE = [255, 255, 255];
  const LGREY = [245, 247, 249];
  const DGREY = [55, 65, 81];
  const GREEN = [27, 94, 32];
  const ORANGE= [191, 54, 12];
  const RED   = [183, 28, 28];

  /* ── HEADER BAR ── */
  doc.setFillColor(...BLUE);
  doc.rect(0, 0, PW, 28, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('Structural Sealant Bite Calculator', ML, 11);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  doc.text('UCW Glass Bonding  |  IS 875 Part 3 (2015) & ETAG 002', ML, 17);
  doc.text(`Report generated: ${formatDate(new Date().toISOString().slice(0,10))}`, ML, 22.5);
  y = 35;

  /* ── PROJECT INFO BOX ── */
  doc.setFillColor(...LGREY);
  doc.roundedRect(ML, y, CW, 26, 2, 2, 'F');
  doc.setDrawColor(200, 210, 230);
  doc.roundedRect(ML, y, CW, 26, 2, 2, 'S');
  doc.setTextColor(...DGREY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Project Information', ML + 4, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text([
    `Project: ${r.projectName}`,
    `Engineer: ${r.engineerName}     Company: ${r.companyName}     Date: ${formatDate(r.calcDate)}`
  ], ML + 4, y + 14, { lineHeightFactor: 1.5 });
  y += 32;

  /* ── INPUT SUMMARY TABLE ── */
  const terrainLabels = { 1: 'Cat I – Open coastal/flat', 2: 'Cat II – Open terrain', 3: 'Cat III – Suburban', 4: 'Cat IV – Dense city' };
  doc.autoTable({
    startY: y,
    head: [['Input Parameter', 'Value']],
    body: [
      ['Location', `${r.city}, ${r.country}`],
      ['Terrain Category', terrainLabels[r.terrainCat]],
      ['Panel Width', `${r.W.toFixed(3)} m`],
      ['Panel Height', `${r.H.toFixed(3)} m`],
      ['Number of Floors / Inst. Height', `${r.floors} floors  (${r.instH.toFixed(1)} m above ground)`],
      ['Glass Thickness', `${r.thk_mm} mm`],
      ['Glass Type', r.glassTypeLabel],
      ['Sealant Brand & Product', `${r.brand}  —  ${r.productName}`],
      ['Allow. Tensile Strength (sigma_des)', `${r.sigma.toFixed(3)} N/mm²`],
      ['Allow. Shear Strength (tau_des)', `${r.tau.toFixed(3)} N/mm²`],
      ['Bonding Configuration', r.bondConfig === '4' ? '4-Sided (all edges)' : '2-Sided (top & bottom)']
    ],
    headStyles: { fillColor: BLUE, textColor: WHITE, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: DGREY },
    alternateRowStyles: { fillColor: LGREY },
    columnStyles: { 0: { cellWidth: 75, fontStyle: 'bold' } },
    margin: { left: ML, right: MR },
    tableWidth: CW
  });
  y = doc.lastAutoTable.finalY + 6;

  /* ── CALCULATION STEPS TABLE ── */
  doc.autoTable({
    startY: y,
    head: [['Step', 'Calculation', 'Value']],
    body: [
      ['Basic wind speed',    `Vb from IS 875 Part 3, ${r.city}`,    `${r.Vb.toFixed(0)} m/s`],
      ['Height factor k2',   `k2 (height=${r.instH.toFixed(1)}m, Terrain Cat ${r.terrainCat})`, r.k2.toFixed(3)],
      ['Design wind speed',  'Vz = Vb × k1 × k2 × k3  (k1=1.0, k3=1.0)', `${r.Vz.toFixed(2)} m/s`],
      ['Basic wind pressure','pz = 0.6 × Vz²', `${r.pz_kPa.toFixed(3)} kPa`],
      ['Design wind pressure','p_design = pz × 1.8  (Cp factors: suction 1.3 + Cpi 0.5)', `${r.p_design_kPa.toFixed(3)} kPa`],
      ['Glass mass',         `W × H × t × ρ × multiplier = ${r.W}×${r.H}×${r.thk_mm/1000}×2500×${lastResult.glassMult}`, `${r.mass.toFixed(2)} kg`],
      ['Glass weight',       'W_glass = mass × 9.81', `${r.weightkN.toFixed(4)} kN`],
      ['Bite (wind)',        `F_wind/(σ_des) = (p×a/${r.bondConfig === '4' ? '2' : '1'}/1000) / σ`, `${r.bs_wind.toFixed(2)} mm`],
      ['Bite (dead load)',   'F_dead/(τ_des) = (W_N / (2×H×1000)) / τ', `${r.bs_dead.toFixed(2)} mm`],
      ['Governing bite',     'max(bs_wind, bs_dead), min 6 mm, round ↑0.5', `${r.bs_final.toFixed(1)} mm`],
      ['Bite depth (e)',     'max(bs_final, 6 mm)  |  ratio bs:e = 1:1 to 1:3', `${r.e.toFixed(1)} mm`]
    ],
    headStyles: { fillColor: DBLUE, textColor: WHITE, fontStyle: 'bold', fontSize: 9 },
    bodyStyles: { fontSize: 8, textColor: DGREY },
    alternateRowStyles: { fillColor: LGREY },
    columnStyles: {
      0: { cellWidth: 38, fontStyle: 'bold' },
      1: { cellWidth: 98 },
      2: { cellWidth: 27, halign: 'right', fontStyle: 'bold' }
    },
    margin: { left: ML, right: MR },
    tableWidth: CW
  });
  y = doc.lastAutoTable.finalY + 6;

  /* ── GOVERNING RESULT BOX ── */
  const statusColor = r.statusClass === 'state-green' ? GREEN
    : r.statusClass === 'state-orange' ? ORANGE : RED;
  doc.setFillColor(...statusColor.map(c => Math.min(255, c + 180))); // light tint
  doc.roundedRect(ML, y, CW, 28, 2, 2, 'F');
  doc.setDrawColor(...statusColor);
  doc.setLineWidth(0.7);
  doc.roundedRect(ML, y, CW, 28, 2, 2, 'S');
  doc.setLineWidth(0.2);

  doc.setTextColor(...statusColor);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('GOVERNING SEALANT BITE WIDTH (bs)', ML + 4, y + 7);
  doc.setFontSize(18);
  doc.text(`${r.bs_final.toFixed(1)} mm`, ML + 4, y + 19);
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(`Bite Depth (e): ${r.e.toFixed(1)} mm     Ratio bs:e = ${r.bs_final.toFixed(1)}:${r.e.toFixed(1)}`, ML + 55, y + 12);
  doc.text(r.statusLabel.replace(/[✔✗⚠]/g, '').trim(), ML + 55, y + 19);
  y += 34;

  /* ── CROSS-SECTION DIAGRAM (vector) ── */
  if (y + 65 > PH - 20) { doc.addPage(); y = MT; }

  const bs = r.bs_final, e = r.e;
  const dX = ML, dW = CW, dH = 58;
  const bsW = Math.min(70, bs * 2.2);    // visual width for sealant (mm on PDF)
  const eH  = Math.min(22, e * 1.1) + 4; // visual height for sealant

  const frameHpdf  = 14;
  const glassHpdf  = 14;
  const sealYpdf   = dX + frameHpdf;
  const glassYpdf  = y + frameHpdf + eH;
  const dcx        = dX + dW / 2;
  const sealXpdf   = dcx - bsW / 2;

  // Title
  doc.setTextColor(...BLUE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('Cross-Section Detail — Structural Sealant Joint (Schematic)', ML, y - 1);
  y += 3;

  // Frame
  doc.setFillColor(120, 144, 156);
  doc.rect(ML, y, CW, frameHpdf, 'F');
  doc.setTextColor(...WHITE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('ALUMINUM FRAME', dcx, y + 9, { align: 'center' });

  // Sealant
  doc.setFillColor(255, 193, 7);
  doc.setDrawColor(255, 143, 0);
  doc.rect(sealXpdf, y + frameHpdf, bsW, eH, 'FD');
  if (eH > 8) {
    doc.setTextColor(93, 64, 55);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7);
    doc.text('SEALANT', dcx, y + frameHpdf + eH / 2 + 2, { align: 'center' });
  }

  // Glass
  doc.setFillColor(187, 222, 251);
  doc.setDrawColor(13, 71, 161);
  doc.rect(ML, y + frameHpdf + eH, CW, glassHpdf, 'FD');
  doc.setTextColor(13, 71, 161);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('GLASS PANE', dcx, y + frameHpdf + eH + 9, { align: 'center' });

  // Bite width arrow (below glass)
  const awY = y + frameHpdf + eH + glassHpdf + 5;
  doc.setDrawColor(...BLUE);
  doc.setLineWidth(0.3);
  doc.line(sealXpdf, awY, sealXpdf + bsW, awY);
  doc.line(sealXpdf, awY - 1.5, sealXpdf, awY + 1.5);
  doc.line(sealXpdf + bsW, awY - 1.5, sealXpdf + bsW, awY + 1.5);
  doc.setTextColor(...BLUE);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(`Bite Width (bs) = ${bs.toFixed(1)} mm`, dcx, awY + 4, { align: 'center' });

  // Bite depth arrow (right side)
  const adX = sealXpdf + bsW + 5;
  doc.setDrawColor(...BLUE);
  doc.line(adX, y + frameHpdf, adX, y + frameHpdf + eH);
  doc.line(adX - 1.5, y + frameHpdf, adX + 1.5, y + frameHpdf);
  doc.line(adX - 1.5, y + frameHpdf + eH, adX + 1.5, y + frameHpdf + eH);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7);
  doc.text(`e = ${e.toFixed(1)} mm`, adX + 3, y + frameHpdf + eH / 2 + 2);

  y += frameHpdf + eH + glassHpdf + 14;

  /* ── DISCLAIMER ── */
  if (y + 14 > PH - 10) { doc.addPage(); y = MT; }
  doc.setFillColor(255, 243, 224);
  doc.roundedRect(ML, y, CW, 14, 2, 2, 'F');
  doc.setTextColor(191, 54, 12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('DISCLAIMER:', ML + 3, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.text('This calculation is for preliminary design only. Verify results with the sealant manufacturer\'s', ML + 25, y + 5.5);
  doc.text('technical representative and a licensed structural engineer before construction.', ML + 25, y + 10);

  /* ── FOOTER on all pages ── */
  const pageCount = doc.getNumberOfPages();
  for (let p = 1; p <= pageCount; p++) {
    doc.setPage(p);
    doc.setFillColor(38, 50, 56);
    doc.rect(0, PH - 8, PW, 8, 'F');
    doc.setTextColor(176, 190, 197);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.text('Structural Sealant Bite Calculator  |  IS 875 Part 3 (2015)  |  For preliminary design only',
      PW / 2, PH - 3, { align: 'center' });
    doc.text(`Page ${p} of ${pageCount}`, PW - MR, PH - 3, { align: 'right' });
  }

  /* ── Save ── */
  const filename = `Sealant_Bite_${r.city}_${r.W}x${r.H}m_${new Date().toISOString().slice(0,10)}.pdf`;
  doc.save(filename);
}

/* ══════════════════════════════════════════════════════════════
   UTILITY
══════════════════════════════════════════════════════════════ */

function formatDate(dateStr) {
  try {
    const d = new Date(dateStr + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' });
  } catch {
    return dateStr;
  }
}
