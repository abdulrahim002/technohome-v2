import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execSync } from 'child_process';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const adminWebDir = path.resolve(__dirname, '..');

async function ensureDependencies() {
  try {
    await import('playwright');
  } catch (e) {
    console.log('Playwright is not installed. Installing Playwright devDependency...');
    execSync('npm install -D playwright', { cwd: adminWebDir, stdio: 'inherit' });
    console.log('Installing Playwright Chromium browser binaries...');
    execSync('npx playwright install chromium', { cwd: adminWebDir, stdio: 'inherit' });
  }
}

async function run() {
  await ensureDependencies();
  const { chromium } = await import('playwright');
  
  // Detect local server port
  const portsToTry = [5173, 3000, 8080, 3001];
  let port = 5173;
  let serverFound = false;

  for (const p of portsToTry) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 1000);
      const res = await fetch(`http://localhost:${p}`, { signal: controller.signal });
      clearTimeout(timeoutId);
      if (res.ok || res.status < 500) {
        port = p;
        serverFound = true;
        break;
      }
    } catch (e) {
      // Ignored
    }
  }

  const baseUrl = `http://localhost:${port}`;
  console.log(`Using base URL: ${baseUrl} (Detected automatically: ${serverFound ? 'Yes' : 'No, defaulting to 5173'})`);

  const screenshotDir = path.join(adminWebDir, 'screenshots');
  if (!fs.existsSync(screenshotDir)) {
    fs.mkdirSync(screenshotDir, { recursive: true });
    console.log(`Created screenshots directory at: ${screenshotDir}`);
  }

  // Launch browser with fallbacks
  let browser;
  const launchOptionsList = [
    { headless: true, args: ['--no-sandbox', '--disable-setuid-sandbox'] },
    { headless: true, channel: 'chrome', args: ['--no-sandbox', '--disable-setuid-sandbox'] },
    { headless: true, channel: 'msedge', args: ['--no-sandbox', '--disable-setuid-sandbox'] }
  ];

  for (const options of launchOptionsList) {
    try {
      console.log(`Attempting to launch browser with options: ${JSON.stringify(options)}...`);
      browser = await chromium.launch(options);
      console.log('Browser launched successfully!');
      break;
    } catch (e) {
      console.warn(`Launch failed with current options. Error: ${e.message}`);
    }
  }

  if (!browser) {
    throw new Error('Failed to launch browser with any of the attempted configurations.');
  }

  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 }
  });
  const page = await context.newPage();

  console.log('Navigating to login page...');
  await page.goto(baseUrl);

  // Perform login
  try {
    await page.waitForSelector('input[type="text"]', { timeout: 10000 });
    const isLoginVisible = await page.isVisible('input[type="text"]');
    if (isLoginVisible) {
      console.log('Logging in with demo admin credentials...');
      await page.fill('input[type="text"]', '0900000000');
      await page.fill('input[type="password"]', 'adminpassword');
      await page.click('button[type="submit"]');
      await page.waitForSelector('nav', { timeout: 15000 });
      console.log('Login successful!');
    }
  } catch (error) {
    console.error('Error during login:', error.message);
  }

  // Main pages screenshot routing
  const routes = [
    { name: 'dashboard', path: '/' },
    { name: 'requests', path: '/requests' },
    { name: 'technicians', path: '/technicians' },
    { name: 'customers', path: '/customers' },
    { name: 'reports', path: '/reports' },
    { name: 'appliances', path: '/appliances' },
    { name: 'brands', path: '/brands' },
    { name: 'error-codes', path: '/error-codes' },
    { name: 'cities', path: '/cities' }
  ];

  for (const route of routes) {
    const targetUrl = `${baseUrl}${route.path}`;
    console.log(`Capturing main page ${route.name}...`);
    
    // Add delay to prevent overloading the dev server
    await page.waitForTimeout(1500);

    let attempts = 3;
    while (attempts > 0) {
      try {
        await page.goto(targetUrl, { waitUntil: 'load', timeout: 20000 });
        await page.waitForTimeout(1000);
        try {
          const spinners = page.locator('.animate-spin, .loading, [class*="spinner"]');
          const count = await spinners.count();
          if (count > 0) {
            await spinners.first().waitFor({ state: 'hidden', timeout: 10000 });
          }
        } catch (e) {
          // Ignored
        }
        await page.waitForTimeout(1000);
        await page.screenshot({ path: path.join(screenshotDir, `${route.name}.png`), fullPage: true });
        break; // Success
      } catch (e) {
        attempts--;
        console.warn(`Attempt failed for ${route.name} (${e.message}). Remaining attempts: ${attempts}`);
        if (attempts === 0) {
          console.error(`Failed to capture ${route.name} after 3 attempts:`, e.message);
        } else {
          await page.waitForTimeout(2000); // Wait before retrying
        }
      }
    }
  }

  // ==================== SUB-FEATURES & MODALS CAPTURES ====================
  console.log('\n--- Capturing Sub-features & Modals ---');

  // 1. Add Brand Modal
  try {
    console.log('Capturing add brand modal...');
    await page.goto(`${baseUrl}/brands`);
    await page.waitForTimeout(1000);
    // Find the button and click
    const addBrandBtn = page.locator('button:has-text("إضافة ماركة جديدة")');
    if (await addBrandBtn.isVisible()) {
      await addBrandBtn.click();
      await page.waitForSelector('form', { timeout: 5000 });
      await page.waitForTimeout(500); // Wait for modal animation
      await page.screenshot({ path: path.join(screenshotDir, 'add_brand_modal.png') });
      console.log('Saved add_brand_modal.png');
    }
  } catch (e) {
    console.error('Failed to capture add brand modal:', e.message);
  }

  // 2. Add Appliance Modal
  try {
    console.log('Capturing add appliance modal...');
    await page.goto(`${baseUrl}/appliances`);
    await page.waitForTimeout(1000);
    const addApplianceBtn = page.locator('button:has-text("إضافة جهاز جديد")');
    if (await addApplianceBtn.isVisible()) {
      await addApplianceBtn.click();
      await page.waitForSelector('form', { timeout: 5000 });
      await page.waitForTimeout(500);
      await page.screenshot({ path: path.join(screenshotDir, 'add_appliance_modal.png') });
      console.log('Saved add_appliance_modal.png');
    }
  } catch (e) {
    console.error('Failed to capture add appliance modal:', e.message);
  }

  // 3. Technician Details & Verification Modal
  try {
    console.log('Capturing technician details modal...');
    await page.goto(`${baseUrl}/technicians`);
    await page.waitForTimeout(1000);
    
    // Switch to verified tab to ensure we have a seeded technician
    const verifiedTab = page.locator('button:has-text("فنيين معتمدين")');
    if (await verifiedTab.isVisible()) {
      await verifiedTab.click();
      await page.waitForTimeout(1500);
    }
    
    // Wait for the table rows to be loaded
    await page.waitForSelector('table tbody tr', { timeout: 10000 });
    const firstRow = page.locator('table tbody tr').first();
    
    // Trigger click via page evaluate to bypass scale-0 animations
    const eyeBtn = firstRow.locator('.lucide-eye').first();
    const buttonToClick = firstRow.locator('button:has(.lucide-eye)').first();
    if (await buttonToClick.count() > 0) {
      await buttonToClick.evaluate(el => el.click());
      // Wait for modal container
      await page.waitForSelector('text=تفاصيل ملف الفني', { timeout: 5000 });
      await page.waitForTimeout(1000); // Wait for modal layout to settle
      await page.screenshot({ path: path.join(screenshotDir, 'technician_details_modal.png') });
      console.log('Saved technician_details_modal.png');
    } else {
      console.log('Technician details button not found.');
    }
  } catch (e) {
    console.error('Failed to capture technician details modal:', e.message);
  }

  // 4. Edit City Modal
  try {
    console.log('Capturing edit city modal...');
    await page.goto(`${baseUrl}/cities`);
    
    // Wait for city cards to render
    await page.waitForSelector('.glass-card', { timeout: 10000 });
    const firstCityCard = page.locator('.glass-card').first();
    
    // Find the edit button and trigger click via page evaluate
    const editBtn = firstCityCard.locator('button[title="تعديل"]').first();
    if (await editBtn.count() > 0) {
      await editBtn.evaluate(el => el.click());
      await page.waitForSelector('text=تعديل بيانات المدينة', { timeout: 5000 });
      await page.waitForTimeout(1000);
      await page.screenshot({ path: path.join(screenshotDir, 'edit_city_modal.png') });
      console.log('Saved edit_city_modal.png');
    } else {
      console.log('Edit city button not found.');
    }
  } catch (e) {
    console.error('Failed to capture edit city modal:', e.message);
  }

  // 5. Add Error Code Modal
  try {
    console.log('Capturing add error code modal...');
    await page.goto(`${baseUrl}/error-codes`);
    await page.waitForTimeout(1000);
    const addCodeBtn = page.locator('button:has-text("إضافة كود جديد")');
    if (await addCodeBtn.isVisible()) {
      await addCodeBtn.click();
      await page.waitForSelector('text=إضافة كود جديد', { timeout: 5000 });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(screenshotDir, 'add_error_code_modal.png') });
      console.log('Saved add_error_code_modal.png');
    }
  } catch (e) {
    console.error('Failed to capture add error code modal:', e.message);
  }

  // 6. Report Details Modal
  try {
    console.log('Capturing report details modal...');
    await page.goto(`${baseUrl}/reports`);
    await page.waitForTimeout(1000);
    
    // Check if there is an eye button in the reports table
    const eyeBtn = page.locator('table tbody tr').first().locator('.lucide-eye').first();
    if (await eyeBtn.isVisible()) {
      await eyeBtn.click();
      await page.waitForSelector('text=معالجة وحل الشكوى', { timeout: 5000 });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(screenshotDir, 'report_details_modal.png') });
      console.log('Saved report_details_modal.png');
    } else {
      console.log('Report details eye button not found/visible.');
    }
  } catch (e) {
    console.error('Failed to capture report details modal:', e.message);
  }

  await browser.close();
  console.log('All screenshots (including sub-features) completed successfully!');
}

run().catch(err => {
  console.error('Fatal error running screenshot script:', err);
  process.exit(1);
});
