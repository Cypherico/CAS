import assert from 'node:assert/strict';
const playwright = await import(process.env.STUDY_CAS_PLAYWRIGHT ?? 'playwright');
const url = process.argv[2] || 'http://127.0.0.1:4173/';
const engine = playwright[process.env.STUDY_CAS_BROWSER ?? 'chromium'];
const brow = await engine.launch(engine.name() === 'chromium' ? { executablePath: process.env.STUDY_CAS_CHROMIUM } : {});
try {
  const page = await brow.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);
  const entry = page.getByRole('textbox', { name:'Expression', exact:true });
  await entry.waitFor();
  await page.getByRole('button', {name:'Switch angle mode'}).waitFor();
  await entry.fill('solve(d(-10*e^(-t)*sin(6*t),t)=0,t)|0<=t<=2');
  await entry.press('Enter');
  const result = text=>page.locator('#history .calculation').last().getByRole('button',{name:'Recall result '+text,exact:true});
  await result('t=arctan(6)/6 or t=(arctan(6)+pi)/6 or t=(arctan(6)+pi*2)/6 or t=(arctan(6)+pi*3)/6').waitFor({timeout:5000});
  await page.keyboard.press('Meta+m');
  for (const key of ['5','5','b']) await page.keyboard.press(key);
  const dialog = page.locator('#distribution-dialog');
  await dialog.getByRole('heading',{name:'binomCdf'}).waitFor({timeout:5000});
  for (const [label,value] of [['Number of trials','10'],['Probability of success','.15'],['Lower bound','4'],['Upper bound','10']])
    await dialog.getByLabel(label,{exact:true}).fill(value);
  await dialog.getByRole('button',{name:'OK',exact:true}).click();
  await entry.press('Enter');
  await result('0.0499697988785').waitFor({timeout:5000});
  await page.getByRole('button',{name:'Insert page',exact:true}).click();
  await page.getByRole('button',{name:'B Graphs',exact:true}).click();
  const first=page.getByRole('textbox',{name:'f1(x)',exact:true});
  const second=page.getByRole('textbox',{name:'f2(x)',exact:true});
  await first.fill('1-1/(x+1)^2|x>-1');
  await first.press('Enter');
  await second.fill('1/sqrt(1-x)-1|x<1');
  await second.press('Enter');
  assert.equal(await page.locator('#plot .plot-curve').count(),2);
  const tool=page.locator('#graph-tool');
  async function find(menuKey,lower,upper) {
    await page.keyboard.press('Meta+m');
    for (const key of ['6',menuKey]) await page.keyboard.press(key);
    await tool.getByLabel('Lower bound',{exact:true}).fill(lower);
    await tool.getByLabel('Upper bound',{exact:true}).fill(upper);
    await tool.getByRole('button',{name:'Find',exact:true}).click();
    return (await page.locator('#graph-output').textContent()).trim();
  }
  assert.equal(await find('4','-.1','.1'),'Intersection · (0, 0)');
  assert.equal(await find('4','.5','.8'),'Intersection · (0.618, 0.618)');
  const area=await find('8','0','(sqrt(5)-1)/2');
  assert.match(area,/Bounded Area · 0\.09$/);
  await page.locator('#plot .plot-area').waitFor({timeout:5000});
  assert.deepEqual(errors,[]);
  console.log('2026 standard B2aii, B5e (2 intersections + area), and NHT B3biv passed in '+engine.name()+' on '+url);
} finally { await brow.close(); }
