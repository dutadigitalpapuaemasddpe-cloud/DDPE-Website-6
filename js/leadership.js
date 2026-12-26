(function(g,f){if(typeof module==='object'&&module.exports)module.exports=f();else g.DDPELeadership=f();})(typeof window!=='undefined'?window:globalThis,function(){
 'use strict';
 const UNIT_META={
  induk:{eyebrow:'Lapis I · Kode Grup DP-BPH',title:'Badan Pengurus Harian (BPH) DDPE',desc:'Mengendalikan operasional harian, persuratan, dan keuangan utama DDPE secara terpisah dari kas Perkumpulan induk.'},
  divisi:{eyebrow:'Lapis II · Kode Grup DP-DIV',title:'3 Divisi Pendukung',desc:'Menopang kemitraan & pendanaan satu pintu, media kreatif, serta tata kelola SDM & 3 angkatan Duta per tahun.'},
  dldpe:{eyebrow:'Lapis III · Pilar 1 · Kode DL',title:'DLDPE · Pilar Literasi Digital',desc:'Mengelola kurikulum dan aksi berpikir kritis, anti-hoaks, keamanan akun & privasi, etika digital, serta penggunaan AI secara bertanggung jawab.'},
  didpe:{eyebrow:'Lapis III · Pilar 2 · Kode DI',title:'DIDPE · Pilar Inovasi Digital',desc:'Memfasilitasi pemetaan persoalan lokal Mimika & Papua Tengah, design thinking, prototipe digital sederhana, dan teknologi tepat guna.'},
  amex:{eyebrow:'Lapis IV · Unit Relawan · Kode AX',title:'AMEX · Asa Mimika Expedition',desc:'Memimpin rekrutmen relawan per batch dan aksi pengabdian lapangan di sekolah maupun kampung di Kabupaten Mimika dengan rencana keselamatan resmi.'}
 };
 const UNIT_ORDER=['induk','divisi','dldpe','didpe','amex'];
 const esc=v=>String(v==null?'':v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function photo(v){if(typeof v!=='string'||!v)return '';try{const u=new URL(v,'https://www.ddpe.my.id/');return u.protocol==='https:'&&!u.username&&!u.password?u.href:'';}catch(_){return '';}}
 function badgeClass(label){
  const l=String(label||'').toLowerCase();
  if(l.includes('founder'))return 'leadership-badge leadership-badge-history';
  if(l.includes('rangkap'))return 'leadership-badge leadership-badge-dual';
  return 'leadership-badge';
 }
 function card(m){
  const vacant=m.status!=='active',image=photo(m.photo),initials=(m.name||'DDPE').split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]).join('').toUpperCase();
  const badges=Array.isArray(m.badges)?m.badges.filter(Boolean):[];
  const statusLabel=m.status==='selection'?'Dalam Tahap Pemilihan':'Belum Terisi';
  const codePill=m.code?'<span class="leadership-code">'+esc(m.code)+'</span>':'';
  const periodPill='<span class="leadership-period">Periode '+esc(m.period_start)+'–'+esc(m.period_end)+'</span>';
  const roleEn=m.role_en?'<span class="leadership-role-en">'+esc(m.role_en)+'</span>':'';
  const badgeHtml=badges.length?'<div class="leadership-badges">'+badges.map(b=>'<span class="'+badgeClass(b)+'">'+esc(b)+'</span>').join('')+'</div>':'';
  return '<article class="leadership-card '+(m.level===1?'leadership-executive':'leadership-team')+(vacant?' leadership-vacant':'')+'">'
   +(!vacant&&image
     ?'<img class="leadership-photo" src="'+esc(image)+'" alt="'+esc(m.alt||m.name)+'" width="400" height="500" loading="lazy">'
     :'<div class="leadership-monogram'+(vacant?' is-vacant':'')+'" aria-hidden="true">'+(vacant?'—':esc(initials))+'</div>')
   +'<div class="leadership-copy">'
   +'<div class="leadership-meta-row">'+codePill+periodPill+'</div>'
   +'<h3>'+esc(vacant?m.role:m.name)+'</h3>'
   +(!vacant?'<p class="leadership-role">'+esc(m.role)+roleEn+'</p>':(m.role_en?'<p class="leadership-role">'+roleEn+'</p>':''))
   +(vacant?'<span class="leadership-status">'+statusLabel+'</span>':'')
   +badgeHtml
   +(m.summary?'<p class="leadership-summary">'+esc(m.summary)+'</p>':'')
   +'</div></article>';
 }
 function unitStats(rows){
  const activeCount=rows.filter(m=>m.status==='active').length;
  const vacantCount=rows.filter(m=>m.status!=='active').length;
  const codes=new Set(rows.map(m=>m.code).filter(Boolean));
  const parts=[activeCount+' pengurus aktif'];
  if(vacantCount)parts.push(vacantCount+' posisi kosong sementara');
  if(codes.size)parts.unshift(codes.size+' posisi');
  return parts.join(' · ');
 }
 function renderDivisionGroups(rows){
  const groups=[];
  const seen=new Map();
  for(const m of rows){
   const label=m.division||'Divisi Pendukung';
   if(!seen.has(label)){const g={label,rows:[]};seen.set(label,g);groups.push(g);}
   seen.get(label).rows.push(m);
  }
  return groups.map(g=>{
   const leads=g.rows.filter(m=>m.level===1),staff=g.rows.filter(m=>m.level===2);
   const activeN=g.rows.filter(m=>m.status==='active').length;
   return '<div class="leadership-subgroup"><div class="leadership-subgroup-head"><h3>'+esc(g.label)+'</h3><span>'+activeN+' pengurus aktif</span></div>'
    +(leads.length?'<div class="leadership-executives">'+leads.map(card).join('')+'</div>':'')
    +(staff.length?'<div class="leadership-team-grid">'+staff.map(card).join('')+'</div>':'')
    +'</div>';
  }).join('');
 }
 function resolveUnits(unit){
  if(!unit||unit==='all')return UNIT_ORDER;
  if(unit==='core')return ['induk','divisi'];
  return UNIT_ORDER.filter(u=>u===unit);
 }
 function render(data,unit){
  const members=Array.isArray(data&&data.members)?data.members:[];
  return resolveUnits(unit).map(u=>{
   const meta=UNIT_META[u],rows=members.filter(m=>m.unit===u).sort((a,b)=>a.order-b.order);
   const executives=rows.filter(m=>m.level===1),team=rows.filter(m=>m.level===2);
   const hasDivisions=u==='divisi'&&rows.some(m=>m.division);
   const body=hasDivisions
    ?renderDivisionGroups(rows)
    :(executives.length?'<div class="leadership-executives">'+executives.map(card).join('')+'</div>':'')
     +(team.length?'<div class="leadership-team-grid">'+team.map(card).join('')+'</div>':'');
   return '<section class="leadership-unit" id="unit-section-'+u+'" aria-labelledby="unit-'+u+'"><header class="leadership-section-heading"><p class="eyebrow">'+esc(meta.eyebrow)+'</p><h2 id="unit-'+u+'">'+esc(meta.title)+'</h2><span>'+esc(unitStats(rows))+'</span>'+(meta.desc?'<p class="leadership-unit-desc">'+esc(meta.desc)+'</p>':'')+'</header>'
    +(rows.length?body:'<p class="leadership-empty">Susunan unit ini sedang diperbarui. <a href="kontak.html">Hubungi DDPE</a></p>')
    +'</section>';
  }).join('');
 }
 function bindControls(){
  const host=document.getElementById('leadership-directory');
  const bar=document.querySelector('[data-leadership-controls]');
  if(!host||!bar)return;
  const chips=Array.from(bar.querySelectorAll('[data-unit-filter]'));
  const search=bar.querySelector('[data-leadership-search]');
  const countEl=bar.querySelector('[data-leadership-count]');
  let activeUnit='all';
  function update(){
   const q=String(search?search.value:'').trim().toLowerCase();
   let visibleCards=0;
   host.querySelectorAll('.leadership-unit').forEach(sec=>{
    const u=sec.id.replace('unit-section-','');
    const unitMatch=activeUnit==='all'||u===activeUnit;
    if(!unitMatch){sec.hidden=true;return;}
    let secCount=0;
    sec.querySelectorAll('.leadership-card').forEach(el=>{
     const match=!q||el.textContent.toLowerCase().includes(q);
     el.hidden=!match;
     if(match)secCount++;
    });
    sec.querySelectorAll('.leadership-subgroup').forEach(sub=>{
     const any=Array.from(sub.querySelectorAll('.leadership-card')).some(c=>!c.hidden);
     sub.hidden=!any;
    });
    sec.hidden=secCount===0;
    visibleCards+=secCount;
   });
   if(countEl){
    countEl.textContent=q||activeUnit!=='all'
     ?(visibleCards?('Menampilkan '+visibleCards+' posisi/personel'):'Tidak ada personel yang cocok dengan pencarian.')
     :'Menampilkan seluruh 4 lapis struktur (17 posisi · 22 pengurus aktif)';
   }
  }
  if(!bar.dataset.ready){
   bar.dataset.ready='true';
   chips.forEach(btn=>{
    btn.addEventListener('click',()=>{
     activeUnit=btn.getAttribute('data-unit-filter')||'all';
     chips.forEach(c=>c.setAttribute('aria-pressed',c===btn?'true':'false'));
     update();
    });
   });
   if(search)search.addEventListener('input',update);
  }
  update();
 }
 function apply(data){
  const host=document.getElementById('leadership-directory');if(!host)return;
  const targetUnits=resolveUnits(host.dataset.leadershipUnit);
  host.innerHTML=render(data,host.dataset.leadershipUnit);
  const periods=[...new Set((data.members||[]).filter(m=>targetUnits.includes(m.unit)).map(m=>m.period_start+'–'+m.period_end))];
  const badge=document.querySelector('.leadership-hero .leadership-period');
  if(badge){badge.textContent=periods.length?'Masa Bakti '+periods.join(' / '):'Kepengurusan DDPE 2026–2029';}
  const state=document.getElementById('leadership-state');if(state)state.textContent='';
  bindControls();
 }
 if(typeof document!=='undefined'){
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindControls);
  else bindControls();
 }
 return {render,apply,UNIT_META,UNIT_ORDER};
});
