const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const vm=require('node:vm');
const read=f=>fs.readFileSync(path.join(__dirname,f),'utf8');
const html=read('index.html');
const {reconcile,reportCSV,splitCSV}=vm.runInNewContext(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1]+'\n;({reconcile,reportCSV,splitCSV})');
const a=read('supplier-sample.csv'), b=read('store-sample.csv');
const options={supplier:{sep:';',cols:[0,2,3]},store:{sep:',',cols:[0,2,3]}};
test('realistic pair: independent delimiters and mapping, six issues, row references',()=>{
 const r=reconcile(a,b,options);
 assert.equal(r.skuCount,8);assert.equal(r.same,2);assert.equal(r.issues.length,6);
 const row=r.issues.find(x=>x[0]==='A-002');
 assert.deepEqual(Array.from(row),['A-002','Остаток','250','250','0','7','Поставщик: строка 3; магазин: строка 3']);
 assert.equal(splitCSV(reportCSV(r.issues),';').length,7);
});
test('refuses missing, duplicate and out-of-range column mappings',()=>{
 for(const cols of [[0,0,3],[-1,2,3],[0,2,10]]){
   assert.throws(()=>reconcile(a,b,{...options,supplier:{sep:';',cols}}),/три разные колонки/);
 }
});
test('the samples downloaded from the UI are the same inputs as the repo files',()=>{
 const embedded=JSON.parse(html.match(/const samplePair=(.*);\n<\/script>/)[1]);
 for(const item of embedded)assert.equal(item.content,read(item.name));
});

const {inspectHeader,auditSource,decodeText}=vm.runInNewContext(html.match(/<script id="core">([\s\S]*?)<\/script>/)[1]+'\n;({inspectHeader,auditSource,decodeText})',{TextDecoder,Uint8Array});
const testBitrix=read('bitrix-sample.csv');
const test1c=read('1c-sample.tsv');
test('recognizes technical Bitrix headers and 1C report title lines without losing source row numbers',()=>{
 const mapping={supplier:inspectHeader(testBitrix),store:inspectHeader(test1c)};
 assert.equal(mapping.supplier.sep,';'); assert.equal(mapping.store.sep,'\t'); assert.equal(mapping.store.headerLine,4);
 const r=reconcile(testBitrix,test1c,mapping);
 assert.equal(r.same,2); assert.equal(r.issues.length,1);
 assert.deepEqual(Array.from(r.issues[0]),['0008','Остаток','249','249','0','3','Поставщик: строка 3; магазин: строка 6']);
});
test('does not silently select between two Bitrix price types',()=>{
 const source=testBitrix.replace('CV_PRICE_1;', 'CV_PRICE_1;CV_PRICE_2;');
 assert.equal(inspectHeader(source).cols[1],-1);
});
test('single-file diagnostics count bad data and duplicates, not empty codes as stock zero',()=>{
 const input='Артикул;Цена;Количество\r\n1;10;0\r\n1;10;2\r\n2;12;\r\n;14;2';
 const audit=auditSource(input,'Источник',inspectHeader(input));
 assert.equal(audit.total,4); assert.equal(audit.invalid,2); assert.equal(audit.duplicates,1);
});
test('UTF-16 with BOM and Windows-1251 can be read; XLSX is rejected with instructions',()=>{
 assert.equal(decodeText(Buffer.from('\uFEFF'+test1c,'utf16le')),test1c);
 assert.equal(decodeText(Uint8Array.from([0xc0,0xf0,0xf2,0xe8,0xea,0xf3,0xeb,0x3b])),'Артикул;');
 assert.throws(()=>decodeText(Uint8Array.from([0x50,0x4b,0x03,0x04])),/CSV UTF-8/);
});


test('report includes exact signed numeric differences without guessing missing values',()=>{
 const make=rows=>'Артикул;Цена;Остаток\n'+rows.join('\n');
 const supplier=make(['0001;10000000000000000.01;-0,001','A;1;2','B;9;3','D;2;3','D;3;3','F;5;4']);
 const shop=make(['0001;10000000000000000;0,003','A;1;1','B;9;','D;5;3']);
 const table=splitCSV(reportCSV(reconcile(supplier,shop).issues),';');
 const bySku=new Map(Array.from(table.slice(1),r=>[r.cells[0],Array.from(r.cells)]));
 assert.deepEqual(bySku.get('0001').slice(7),['+0.01','-0.004']);
 assert.deepEqual(bySku.get('A').slice(7),['0','+1']);
 for(const sku of ['B','D','F'])assert.deepEqual(bySku.get(sku).slice(7),['','']);
 assert.equal(table[0].cells.length,9);
 assert.ok(table.every(r=>r.cells.length===9));
});
