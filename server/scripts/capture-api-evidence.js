/**
 * ╔══════════════════════════════════════════════════════════╗
 * ║   TechnoHome — API Screenshot Capturer                  ║
 * ║   يلتقط لقطات شاشة حقيقية لكل مسار API باستخدام        ║
 * ║   Playwright ويُولّد دليلاً بصرياً للتوثيق الأكاديمي   ║
 * ╚══════════════════════════════════════════════════════════╝
 *
 * الاستخدام:
 *   node scripts/capture-api-evidence.js
 *
 * المخرجات:
 *   server/test-evidence/screenshots/   ← لقطات PNG
 *   server/test-evidence/api-evidence.html ← تقرير HTML
 */

const { execSync } = require('child_process');
const fs   = require('fs');
const path = require('path');
const http = require('http');

const BASE_URL   = process.env.API_URL || 'http://localhost:5000';
const SHOTS_DIR  = path.join(__dirname, '..', 'test-evidence', 'screenshots');
const REPORT_DIR = path.join(__dirname, '..', 'test-evidence');
const REPORT_OUT = path.join(REPORT_DIR, 'api-evidence.html');

// ─── إنشاء المجلدات ───────────────────────────────────────
[SHOTS_DIR, REPORT_DIR].forEach(d => {
  if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
});

// ─── تثبيت Playwright عند الحاجة ─────────────────────────
async function ensurePlaywright() {
  try { require.resolve('playwright'); }
  catch {
    console.log('📦 تثبيت Playwright...');
    execSync('npm install playwright --no-save', {
      cwd: path.join(__dirname, '..'), stdio: 'inherit'
    });
    execSync('npx playwright install chromium', {
      cwd: path.join(__dirname, '..'), stdio: 'inherit'
    });
  }
}

// ─── إنشاء Token اختبار ───────────────────────────────────
function makeTempToken() {
  try {
    require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
    const jwt    = require('jsonwebtoken');
    const secret = process.env.JWT_SECRET || 'technohome-test-secret';
    return jwt.sign({ id: 'capture-test-user', role: 'client' }, secret, { expiresIn: '2h' });
  } catch { return 'DUMMY_TOKEN'; }
}

// ─── فتح صفحة Swagger/REST في المتصفح وتصويرها ───────────
// نستخدم صفحة HTML مخصصة تعرض نتيجة الـ API في واجهة أنيقة
async function buildAPIViewerPage(token) {
  /**
   * صفحة HTTP وهمية تعرض مسارات TechnoHome بطريقة مرئية احترافية
   * شبيهة بـ Swagger UI لكن مخصصة للتوثيق الأكاديمي
   */
  const endpoints = [
    {
      id:       'health',
      method:   'GET',
      path:     '/api/health',
      label:    'Health Check',
      desc:     'التحقق من تشغيل السيرفر',
      auth:     false,
      body:     null,
      expected: 200,
    },
    {
      id:       'brands',
      method:   'GET',
      path:     '/api/service-requests/lookups/brands',
      label:    'GET Brands Lookup',
      desc:     'جلب قائمة الماركات النشطة',
      auth:     false,
      body:     null,
      expected: 200,
    },
    {
      id:       'appliances',
      method:   'GET',
      path:     '/api/service-requests/lookups/appliances',
      label:    'GET Appliances Lookup',
      desc:     'جلب قائمة أنواع الأجهزة',
      auth:     false,
      body:     null,
      expected: 200,
    },
    {
      id:       'cities',
      method:   'GET',
      path:     '/api/service-requests/lookups/cities',
      label:    'GET Cities Lookup',
      desc:     'جلب قائمة المدن والمناطق',
      auth:     false,
      body:     null,
      expected: 200,
    },
    {
      id:       'login_fail',
      method:   'POST',
      path:     '/api/auth/login',
      label:    'POST Auth Login (Invalid)',
      desc:     'اختبار رفض بيانات دخول خاطئة → 401',
      auth:     false,
      body:     { phone: '0000000000', password: 'WrongPassword' },
      expected: 401,
    },
    {
      id:       'me_protected',
      method:   'GET',
      path:     '/api/auth/me',
      label:    'GET /auth/me (No Token)',
      desc:     'اختبار حماية المسارات بدون JWT → 401',
      auth:     false,
      body:     null,
      expected: 401,
    },
    {
      id:       'me_valid',
      method:   'GET',
      path:     '/api/auth/me',
      label:    'GET /auth/me (With Valid Token)',
      desc:     'الوصول بـ JWT صالح من تسجيل دخول حقيقي → 200',
      auth:     true,
      body:     null,
      expected: 200,
    },
    {
      id:       'rate_limit',
      method:   'POST',
      path:     '/api/auth/login',
      label:    'POST Login × 11 (Rate Limit)',
      desc:     'محاكاة تجاوز الحد → 429 Too Many Requests',
      auth:     false,
      body:     { phone: '0999999999', password: 'brute_force' },
      expected: 429,
      repeat:   11,
    },
  ];

  return { endpoints, token };
}

// ─── تشغيل الالتقاط الكامل ───────────────────────────────
async function main() {
  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║   TechnoHome — API Evidence Capturer                    ║');
  console.log('╚══════════════════════════════════════════════════════════╝\n');

  await ensurePlaywright();
  const { chromium } = require('playwright');

  let token = makeTempToken();

  // قبل تنفيذ الاختبارات أجلب token حقيقي بتسجيل دخول فعلي
  console.log('\n🔑 جلب JWT حقيقي من السيرفر...');
  try {
    const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phone: '0910000000', password: 'password123' }),
    });
    if (loginRes.ok) {
      const loginData = await loginRes.json();
      if (loginData.data && loginData.data.token) {
        token = loginData.data.token;
        console.log('✅ تم جلب JWT حقيقي بنجاح');
      } else {
        console.log('⚠️ سيُستخدم JWT مؤقت (token غير موجود في الرد)');
      }
    } else {
      console.log('⚠️ تسجيل الدخول فشل (سيُستخدم JWT مؤقت)');
    }
  } catch (e) {
    console.log('⚠️ خطأ اتصال (سيُستخدم JWT مؤقت):', e.message);
  }

  const { endpoints } = await buildAPIViewerPage(token);

  // ── تشغيل المتصفح ─────────────────────────────────────
  const browser = await chromium.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });
  const context = await browser.newContext({
    viewport: { width: 1400, height: 900 },
    locale:   'ar-LY',
  });
  const page = await context.newPage();

  const capturedResults = [];

  // ── تنفيذ كل طلب API ومعالجة النتيجة ──────────────────
  for (const ep of endpoints) {
    console.log(`\n📸 [${ep.method}] ${ep.path}`);

    let responseData = null;
    let statusCode   = 0;
    let responseTime = 0;
    let errorMsg     = null;
    let attempts     = ep.repeat || 1;

    try {
      // تنفيذ الطلبات المتعددة (لاختبار Rate Limit)
      for (let i = 0; i < attempts; i++) {
        const headers = { 'Content-Type': 'application/json' };
        if (ep.auth) headers['Authorization'] = `Bearer ${token}`;

        const startTime = Date.now();
        const fetchOpts = {
          method:  ep.method,
          headers,
          ...(ep.body ? { body: JSON.stringify(ep.body) } : {}),
        };

        try {
          const res = await fetch(`${BASE_URL}${ep.path}`, fetchOpts);
          responseTime = Date.now() - startTime;
          statusCode   = res.status;
          try { responseData = await res.json(); } catch { responseData = {}; }
          if (i === attempts - 1) {
            console.log(`   → Status: ${statusCode} | Time: ${responseTime}ms`);
          }
        } catch (fetchErr) {
          errorMsg = fetchErr.message;
          console.log(`   → Fetch Error: ${fetchErr.message}`);
        }
      }
    } catch (e) {
      errorMsg = e.message;
    }

    // ── بناء صفحة HTML للنتيجة وتصويرها ─────────────────
    const isSuccess = statusCode >= 200 && statusCode < 300;
    const isExpected = statusCode === ep.expected;
    const statusColor = isSuccess ? '#22c55e' :
                        statusCode === 401 || statusCode === 429 ? '#f59e0b' : '#ef4444';

    const responseStr = responseData
      ? JSON.stringify(responseData, null, 2)
          .replace(/</g, '&lt;').replace(/>/g, '&gt;')
      : (errorMsg || 'لا توجد بيانات');

    const pageHTML = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>API Evidence: ${ep.label}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=Fira+Code:wght@400;500&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'Cairo', sans-serif;
      background: #0f172a;
      color: #e2e8f0;
      min-height: 900px;
    }
    .topbar {
      background: linear-gradient(90deg, #0f2744, #1e3a5f);
      padding: 1rem 2rem;
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 1px solid #334155;
    }
    .topbar .logo { font-size: 1.1rem; font-weight: 800; color: #38bdf8; }
    .topbar .ts   { font-size: 0.75rem; color: #94a3b8; }
    .main { padding: 1.5rem 2rem; }
    .req-header {
      display: flex;
      align-items: center;
      gap: 1rem;
      margin-bottom: 1.5rem;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 12px;
      padding: 1.25rem 1.5rem;
    }
    .method-badge {
      font-family: 'Fira Code', monospace;
      font-weight: 700;
      font-size: 0.9rem;
      padding: 0.35rem 0.9rem;
      border-radius: 8px;
      background: ${ep.method === 'GET' ? 'rgba(34,197,94,0.2)' : 'rgba(249,115,22,0.2)'};
      color: ${ep.method === 'GET' ? '#22c55e' : '#f97316'};
      border: 1px solid ${ep.method === 'GET' ? 'rgba(34,197,94,0.4)' : 'rgba(249,115,22,0.4)'};
      white-space: nowrap;
    }
    .url-text {
      font-family: 'Fira Code', monospace;
      font-size: 0.95rem;
      color: #38bdf8;
      flex: 1;
    }
    .status-badge {
      padding: 0.35rem 1.1rem;
      border-radius: 8px;
      font-weight: 700;
      font-size: 1rem;
      background: ${statusColor}22;
      color: ${statusColor};
      border: 1px solid ${statusColor}44;
      white-space: nowrap;
    }
    .expected {
      font-size: 0.8rem;
      padding: 0.25rem 0.7rem;
      border-radius: 6px;
      background: ${isExpected ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)'};
      color: ${isExpected ? '#22c55e' : '#ef4444'};
    }
    .desc-bar {
      background: rgba(56,189,248,0.08);
      border: 1px solid rgba(56,189,248,0.2);
      border-radius: 8px;
      padding: 0.75rem 1.25rem;
      color: #94a3b8;
      font-size: 0.88rem;
      margin-bottom: 1.25rem;
    }
    .metrics {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 1rem;
      margin-bottom: 1.5rem;
    }
    .metric-card {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 10px;
      padding: 1rem;
      text-align: center;
    }
    .metric-card .val { font-size: 1.6rem; font-weight: 800; color: #38bdf8; }
    .metric-card .lbl { font-size: 0.78rem; color: #94a3b8; margin-top: 0.3rem; }
    .panels { display: grid; grid-template-columns: 1fr 1fr; gap: 1.25rem; }
    .panel {
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 10px;
      overflow: hidden;
    }
    .panel-title {
      background: #0f2744;
      padding: 0.7rem 1.25rem;
      font-size: 0.82rem;
      font-weight: 700;
      color: #94a3b8;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      border-bottom: 1px solid #334155;
    }
    .panel pre {
      padding: 1.25rem;
      font-family: 'Fira Code', monospace;
      font-size: 0.78rem;
      line-height: 1.7;
      color: #a8d8f0;
      overflow-x: auto;
      white-space: pre-wrap;
      word-break: break-all;
      max-height: 340px;
      overflow-y: auto;
    }
    .verdict {
      margin-top: 1.25rem;
      padding: 0.9rem 1.5rem;
      border-radius: 10px;
      background: ${isExpected ? 'rgba(34,197,94,0.1)' : 'rgba(239,68,68,0.1)'};
      border: 1px solid ${isExpected ? 'rgba(34,197,94,0.3)' : 'rgba(239,68,68,0.3)'};
      color: ${isExpected ? '#22c55e' : '#ef4444'};
      font-weight: 700;
      font-size: 0.95rem;
    }
  </style>
</head>
<body>
  <div class="topbar">
    <span class="logo">🏠 TechnoHome — API Test Evidence</span>
    <span class="ts">${new Date().toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli' })}</span>
  </div>
  <div class="main">
    <div class="req-header">
      <span class="method-badge">${ep.method}</span>
      <span class="url-text">${BASE_URL}${ep.path}</span>
      <span class="status-badge">${statusCode}</span>
      <span class="expected">${isExpected ? '✅ متوقع' : '⚠️ غير متوقع'}</span>
    </div>
    <div class="desc-bar">📝 ${ep.desc}</div>
    <div class="metrics">
      <div class="metric-card"><div class="val">${statusCode}</div><div class="lbl">HTTP Status Code</div></div>
      <div class="metric-card"><div class="val">${responseTime}ms</div><div class="lbl">Response Time</div></div>
      <div class="metric-card"><div class="val">${ep.auth ? '🔒 JWT' : '🌐 Public'}</div><div class="lbl">نوع التوثيق</div></div>
      <div class="metric-card"><div class="val">${ep.repeat ? ep.repeat + 'x' : '1x'}</div><div class="lbl">عدد الطلبات</div></div>
    </div>
    <div class="panels">
      <div class="panel">
        <div class="panel-title">📤 Request Headers</div>
        <pre>${ep.auth
          ? `Authorization: Bearer [JWT_TOKEN]\nContent-Type: application/json`
          : `Content-Type: application/json\n(No Authorization Header)`
        }${ep.body ? '\n\nRequest Body:\n' + JSON.stringify(ep.body, null, 2) : ''}</pre>
      </div>
      <div class="panel">
        <div class="panel-title">📥 Response Body</div>
        <pre>${responseStr.length > 2000 ? responseStr.substring(0, 2000) + '\n... (مقتطع)' : responseStr}</pre>
      </div>
    </div>
    <div class="verdict">
      ${isExpected ? '✅ اختبار ناجح' : '❌ نتيجة غير متوقعة'} —
      المسار أعاد ${statusCode} ${isExpected ? '(مطابق للمتوقع ' + ep.expected + ')' : '(المتوقع ' + ep.expected + ')'}
      — وقت الاستجابة: ${responseTime}ms
    </div>
  </div>
</body>
</html>`;

    await page.setContent(pageHTML, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(600);

    const shotPath = path.join(SHOTS_DIR, `api_${ep.id}.png`);
    await page.screenshot({ path: shotPath, fullPage: true });
    console.log(`   💾 محفوظ: api_${ep.id}.png`);

    capturedResults.push({
      ep, statusCode, responseTime, responseData, isExpected, shotPath,
    });
  }

  await browser.close();

  // ── توليد تقرير HTML بالصور ──────────────────────────
  const timestamp = new Date().toLocaleString('ar-LY', { timeZone: 'Africa/Tripoli' });
  const slidesHTML = capturedResults.map(({ ep, statusCode, responseTime, isExpected }, idx) => {
    const imgPath = path.join(SHOTS_DIR, `api_${ep.id}.png`).replace(/\\/g, '/');
    const statusColor = statusCode >= 200 && statusCode < 300 ? '#22c55e' :
                        statusCode === 401 || statusCode === 429 ? '#f59e0b' : '#ef4444';
    return `
    <div class="slide ${idx === 0 ? 'active' : ''}">
      <div class="slide-header">
        <span class="sm ${ep.method === 'GET' ? 'get' : 'post'}">${ep.method}</span>
        <code>${ep.path}</code>
        <span class="sc" style="color:${statusColor}">${statusCode}</span>
        <span class="rt">${responseTime}ms</span>
        <span class="verdict-badge ${isExpected ? 'pass' : 'fail'}">${isExpected ? '✅ ناجح' : '❌ فاشل'}</span>
        <span style="color:#94a3b8; font-size:.8rem; margin-right:auto;">${ep.desc}</span>
      </div>
      <img src="file:///${imgPath}" alt="${ep.label}" loading="lazy"/>
    </div>`;
  }).join('');

  const galleryHTML = `<!DOCTYPE html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="UTF-8">
  <title>TechnoHome — API Evidence Gallery</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&display=swap');
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Cairo', sans-serif; background: #0f172a; color: #e2e8f0; }
    .header {
      background: linear-gradient(135deg, #0f2744, #1a1a2e);
      padding: 2rem;
      text-align: center;
      border-bottom: 1px solid #334155;
    }
    .header h1 { font-size: 1.8rem; font-weight: 800; color: #fff; }
    .header p  { color: #94a3b8; margin-top: 0.5rem; }
    .nav {
      display: flex;
      gap: 0.5rem;
      padding: 1rem 2rem;
      background: #1e293b;
      border-bottom: 1px solid #334155;
      flex-wrap: wrap;
    }
    .nav-btn {
      padding: 0.4rem 1rem;
      border-radius: 8px;
      border: 1px solid #334155;
      background: #0f172a;
      color: #94a3b8;
      cursor: pointer;
      font-family: 'Cairo', sans-serif;
      font-size: 0.82rem;
      transition: all 0.2s;
    }
    .nav-btn:hover, .nav-btn.active {
      background: #38bdf8;
      color: #0f172a;
      border-color: #38bdf8;
      font-weight: 700;
    }
    .slides-area { padding: 1.5rem 2rem; }
    .slide { display: none; }
    .slide.active { display: block; }
    .slide-header {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      background: #1e293b;
      border: 1px solid #334155;
      border-radius: 10px 10px 0 0;
      padding: 0.9rem 1.25rem;
      flex-wrap: wrap;
    }
    .sm {
      font-weight: 800;
      font-size: 0.82rem;
      padding: 0.25rem 0.7rem;
      border-radius: 6px;
    }
    .sm.get  { background: rgba(34,197,94,.2);  color: #22c55e; }
    .sm.post { background: rgba(249,115,22,.2); color: #f97316; }
    code { font-family: monospace; color: #38bdf8; font-size: 0.9rem; }
    .sc  { font-weight: 700; font-size: 1rem; }
    .rt  { color: #94a3b8; font-size: 0.85rem; }
    .verdict-badge { padding: .25rem .7rem; border-radius: 6px; font-size: .82rem; font-weight: 700; }
    .verdict-badge.pass { background: rgba(34,197,94,.15); color: #22c55e; }
    .verdict-badge.fail { background: rgba(239,68,68,.15);  color: #ef4444; }
    .slide img {
      width: 100%;
      border: 1px solid #334155;
      border-top: none;
      border-radius: 0 0 10px 10px;
    }
    footer {
      text-align: center;
      padding: 2rem;
      color: #64748b;
      font-size: 0.8rem;
      border-top: 1px solid #1e293b;
      margin-top: 2rem;
    }
  </style>
</head>
<body>
<div class="header">
  <h1>🔬 دليل أدلة اختبار واجهة برمجة التطبيقات</h1>
  <p>API Testing Evidence — TechnoHome | ${timestamp}</p>
</div>
<div class="nav" id="nav"></div>
<div class="slides-area">
  ${slidesHTML}
</div>
<footer>
  أُنشئت آلياً بواسطة TechnoHome API Evidence Capturer — مشروع التخرج 2026
</footer>
<script>
  const slides  = document.querySelectorAll('.slide');
  const navEl   = document.getElementById('nav');
  const labels  = ${JSON.stringify(capturedResults.map(r => r.ep.label))};
  labels.forEach((label, i) => {
    const btn = document.createElement('button');
    btn.className = 'nav-btn' + (i === 0 ? ' active' : '');
    btn.textContent = label;
    btn.onclick = () => {
      slides.forEach(s => s.classList.remove('active'));
      document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
      slides[i].classList.add('active');
      btn.classList.add('active');
    };
    navEl.appendChild(btn);
  });
</script>
</body>
</html>`;

  fs.writeFileSync(REPORT_OUT, galleryHTML, 'utf8');

  console.log('\n╔══════════════════════════════════════════════════════════╗');
  console.log('║   ✅ اكتمل التقاط أدلة API                              ║');
  console.log('╚══════════════════════════════════════════════════════════╝');
  console.log(`\n📸 اللقطات:   ${SHOTS_DIR}`);
  console.log(`📊 التقرير:   ${REPORT_OUT}`);
  console.log('\n💡 افتح api-evidence.html في المتصفح للتقرير المرئي الكامل\n');
}

main().catch(err => {
  console.error('\n💥 خطأ:', err.message);
  process.exit(1);
});
