const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const root=path.join(__dirname,'..');
const source=fs.readFileSync(path.join(root,'index.html'),'utf8').match(/<script id="core">([\s\S]*?)<\/script>/)[1];
const {splitCSV,decimal,reconcile,reportCSV}=vm.runInNewContext(source+'\n;({splitCSV,decimal,reconcile,reportCSV})');
const csv=s=>'sku;price;stock\n'+s;
const one=(sku)=>csv(sku+';1;2');
test('synthetic sample has six issues and two matches',()=>{
 const r=reconcile(...['supplier','store'].map(f=>fs.readFileSync(path.join(root,'examples',f+'.csv'),'utf8')));
 assert.equal(r.skuCount,8);assert.equal(r.same,2);assert.equal(r.issues.length,6);
 assert.deepEqual(Array.from(r.issues,x=>x[1]).sort(),['Дубликат артикула','Некорректное число','Нет у магазина','Нет у поставщика','Остаток','Цена'].sort());
});
test('quoted values, multiline fields, escaped quotes, CRLF and BOM',()=>{
 const rows=splitCSV('\uFEFFa;b\r\n"X;Y";"строка\r\nс ""кавычкой"""',';');
 assert.equal(rows[1].cells[0],'X;Y');assert.equal(rows[1].cells[1],'строка\r\nс "кавычкой"');assert.equal(rows[1].line,2);
});
test('identifiers with leading zeroes and case are distinct',()=>{
 assert.equal(reconcile(one('001'),one('1')).issues.length,2);
 assert.equal(reconcile(one('AB'),one('ab')).issues.length,2);
});
test('decimals compare exactly, support thousands spaces, preserve negative stock',()=>{
 assert.equal(decimal('1 250,50'),'1250.5');assert.equal(decimal('1 25,50'),null);assert.equal(decimal('1.001'),null);
 assert.equal(decimal('-0,00',{signed:true}),'0');assert.equal(reconcile(csv('a;1250.50;-2'),csv('a;1 250,5;-2,0')).same,1);
});
test('comma CSV and decimal comma held in quotes',()=>{
 assert.equal(reconcile('sku,price,stock\n1,"2,5",3',one('different')).issues.length,2);
 assert.equal(reconcile('sku,price,stock\n1,"2,5",3',csv('1;2.50;3')).same,1);
});
test('blank rows, duplicate headers and bad quotations',()=>{
 assert.equal(reconcile('\n\n'+one('Z'),one('Z')).same,1);
 assert.throws(()=>reconcile('sku;price;цена;stock\na;1;1;2',one('a')),/Одноимённые/);
 assert.throws(()=>reconcile(csv('a;"1;2'),one('a')),/кавычки/);
});
test('malformed lines do not count as matches',()=>{
 const r=reconcile(csv('a;1;2;лишнее'),one('a'));assert.equal(r.same,0);assert.equal(r.issues[0][1],'Структура строки');
});
test('report retains negative numeric stock but escapes formula-shaped cells',()=>{
 const r=reportCSV([['=1+1','Остаток','12','','-2','','a;"b"']]);
 assert.ok(r.startsWith('\uFEFF'));assert.ok(r.includes("\"'=1+1\""));assert.ok(r.includes('"-2"'));assert.ok(r.includes('"a;""b"""'));
});
