const { chromium } = require('playwright');
const path = require('path');

async function main() {
  console.log('📸 Generating screenshot for load test report...');
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.setViewportSize({ width: 1280, height: 1200 });
  
  const reportPath = path.resolve(__dirname, '..', 'test-evidence', 'load-test-report.html');
  const fileUrl = `file:///${reportPath.replace(/\\/g, '/')}`;
  
  await page.goto(fileUrl, { waitUntil: 'networkidle' });
  await new Promise(r => setTimeout(r, 3000)); // wait for chart animations
  
  const shotPath = path.resolve(__dirname, '..', 'test-evidence', 'screenshots', 'load_test_report.png');
  await page.screenshot({ path: shotPath, fullPage: true });
  await browser.close();
  console.log('✅ Screenshot saved to:', shotPath);
}

main().catch(err => {
  console.error('❌ Error capturing screenshot:', err);
  process.exit(1);
});
