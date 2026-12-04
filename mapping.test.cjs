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
