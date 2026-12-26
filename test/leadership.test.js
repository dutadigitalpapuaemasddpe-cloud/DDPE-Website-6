'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),L=require('../api/_lib/leadership'),view=require('../js/leadership'),data=require('../data/leadership.json'),fs=require('node:fs');

test('confirmed 2026–2029 roster contains 17 unique positions (15 filled, 2 vacant) and 22 unique active pengurus',()=>{
 assert.equal(data.members.length,24);
 const active=data.members.filter(m=>m.status==='active');
 const vacant=data.members.filter(m=>m.status!=='active');
 const uniqueCodes=new Set(data.members.map(m=>m.code));
 const filledCodes=new Set(active.map(m=>m.code));
 const uniqueActiveNames=new Set(active.map(m=>m.name));
 assert.equal(uniqueCodes.size,17);
 assert.equal(filledCodes.size,15);
 assert.equal(vacant.length,2);
 assert.equal(active.length,22);
 assert.equal(uniqueActiveNames.size,22);
 assert.deepEqual(['induk','divisi','dldpe','didpe','amex'].map(u=>data.members.filter(m=>m.unit===u).length),[5,10,5,2,2]);
 assert.ok(data.members.every(m=>m.period_start===2026&&m.period_end===2029));
 assert.equal(data.members.find(m=>m.name==='Rohilman Putra Jagong').role,'Plt. Ketua DDPE');
 assert.equal(data.members.find(m=>m.name==='Melati Putri Kalean').unit,'amex');
 assert.equal(data.members.find(m=>m.name==='Della Ariyanti').unit,'dldpe');
 assert.equal(data.members.find(m=>m.name==='Rahmani Agtiana').role,'Bendahara DDPE');
 assert.ok(!data.members.some(m=>/General Secretary|Activity Treasurer|General Treasurer|Ambassador|Co-Founder/i.test(m.role)));
 assert.deepEqual(data.members.filter(m=>m.needs_ktp_name).map(m=>m.name),['Satria','Fahri','Arya','Cahaya']);
 assert.ok(L.validate(data));
});

test('leadership validates dates, units, photos, duplicates and vacancy status',()=>{
 const member=data.members[0];
 for(const patch of [{period_end:2025},{unit:'admin'},{photo:'javascript:alert(1)'},{name:''},{level:3},{needs_ktp_name:'yes'}])assert.equal(L.validate({members:[{...member,...patch}]}),null);
 assert.equal(L.validate({members:[member,member]}),null);
 assert.ok(L.validate({members:[{...member,name:'',status:'selection'}]}));
 assert.deepEqual(L.validate({members:[]}),{members:[]});
});

test('rendering separates executives/team, renders badges & codes, hides internal KTP flag, and escapes all person fields',()=>{
 const satria=data.members.find(m=>m.name==='Satria');
 const html=view.render({members:[{...data.members[0],name:'<script>bad()</script>',photo:'javascript:bad()'}, {...data.members[1]}, satria]},'all');
 assert.doesNotMatch(html,/<script>|javascript:|Lengkapi nama KTP|needs_ktp_name/i);
 assert.match(html,/Dalam Tahap Pemilihan/);
 assert.match(html,/DP-BPH-01/);
 assert.match(html,/leadership-executive/);
});

test('four public pages contain correct static roster, umbrella diagram, and no outdated terms',()=>{
 for(const [file,n]of [['pengurus-induk',15],['pengurus-dldpe',5],['pengurus-didpe',2],['struktur',24]]){
  const html=fs.readFileSync(require('node:path').join(__dirname,'..',file+'.html'),'utf8');
  assert.equal((html.match(/<article class="leadership-card /g)||[]).length,n,file);
  assert.doesNotMatch(html,/Nama perseorangan, masa jabatan|General Secretary|Activity Treasurer|General Treasurer|Lengkapi nama KTP/);
 }
 const strukturHtml=fs.readFileSync(require('node:path').join(__dirname,'..','struktur.html'),'utf8');
 assert.match(strukturHtml,/Perkumpulan Karsa Muda Indonesia/);
 assert.match(strukturHtml,/Koordinator Wilayah/);
 assert.match(strukturHtml,/DP-KW/);
 assert.match(strukturHtml,/class="org-tree"/);
 assert.match(strukturHtml,/data-leadership-controls/);
});

test('leadership endpoint requires organization editor and passes version to atomic save',async()=>{
 process.env.SUPABASE_URL='https://db.test';process.env.SUPABASE_ANON_KEY='anon';process.env.SUPABASE_SERVICE_ROLE_KEY='service';
 const original=global.fetch;let permitted=false,saved=null;
 global.fetch=async(url,o={})=>new Response(JSON.stringify(url.includes('/auth/')?{id:'editor'}:url.includes('ddpe_permissions')?(permitted?[{permission:'content_editor',scope_type:'organization',scope_id:null}]:[]):url.includes('/rpc/')?(saved=JSON.parse(o.body),null):[]));
 const response=()=>({setHeader(){},end(v){this.body=v;}});
 try{
  const req={method:'POST',headers:{host:'ddpe.test',authorization:'Bearer x'},body:{action:'save_leadership',leadership:data,version:'2026-11-02T00:00:00Z'}};
  const denied=response();await require('../api/admin')(req,denied);assert.equal(denied.statusCode,403);
  permitted=true;const ok=response();await require('../api/admin')(req,ok);assert.equal(ok.statusCode,200);
  assert.equal(saved.p_version,req.body.version);assert.equal(saved.p_value.members.length,24);
 }finally{global.fetch=original;}
});
