const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const core = html.match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const { reconcile, reportCSV } = vm.runInNewContext(core + '\n;({reconcile,reportCSV})');

test('100 SKUs: all 23 planted issues found, no false positives', () => {
  const supplier = ['Артикул;Цена;Остаток'];
  const store = ['sku;price;stock'];
  const expected = new Map();
  for (let i = 1; i <= 100; i++) {
    const sku = 'SKU-' + String(i).padStart(3, '0');
    if (i <= 8) expected.set(sku, 'Цена');
    else if (i <= 13) expected.set(sku, 'Остаток');
    else if (i <= 17) expected.set(sku, 'Нет у магазина');
    else if (i <= 20) expected.set(sku, 'Нет у поставщика');
    else if (i <= 22) expected.set(sku, 'Дубликат артикула');
    else if (i === 23) expected.set(sku, 'Некорректное число');

    if (i < 18 || i > 20) supplier.push(sku + ';125,50;12');
    if (i === 21 || i === 22) supplier.push(sku + ';99;20');
    if (i < 14 || i > 17) {
      const price = i <= 8 ? '100' : '125.50';
      const stock = i >= 9 && i <= 13 ? '8' : i === 23 ? 'N/A' : '12';
      store.push([sku, price, stock].join(';'));
    }
  }

  const result = reconcile(supplier.join('\n'), store.join('\n'));
  assert.equal(result.skuCount, 100);
  assert.equal(result.same, 77);
  assert.equal(result.issues.length, 23);
  assert.deepEqual(new Map(Array.from(result.issues, ([sku, issue]) => [sku, issue])), expected);
  assert.equal(reportCSV(result.issues).trim().split('\r\n').length, 24);
});
