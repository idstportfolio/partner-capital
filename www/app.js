const supabaseClient = window.supabase.createClient(
  window.PC_CONFIG.supabaseUrl,
  window.PC_CONFIG.supabaseAnonKey
);
window.supabaseClient = supabaseClient;
const $=s=>document.querySelector(s);const rupiah=n=>'Rp '+Number(n||0).toLocaleString('id-ID');
const state={role:'investor',page:'dashboard',data:{transactions:[],investors:[],agreements:[],members:[]}};
state.data.members=Array.isArray(state.data.members)?state.data.members:[];
state.data.investors=Array.isArray(state.data.investors)?state.data.investors:[];
state.data.transactions=Array.isArray(state.data.transactions)?state.data.transactions:[];
state.data.agreements=Array.isArray(state.data.agreements)?state.data.agreements:[];
function save(){ /* Data utama tersimpan di Supabase, bukan localStorage. */ }
function setCloudStatus(label, title){
  const badge=$('#modeBadge');
  if(!badge)return;
  badge.textContent=label;
  badge.title=title||'Status koneksi database Supabase';
}
async function writeAudit(tableName, recordId, action, afterData){
  try { await supabaseClient.from('audit_logs').insert({table_name:tableName,record_id:recordId,action,after_data:afterData,actor_id:(await supabaseClient.auth.getUser()).data.user?.id||null}); } catch(e) { console.warn('Audit log tidak tersimpan:',e); }
}
async function loadCloudData(){
  setCloudStatus('MENYINKRONKAN','Sedang mengambil data dari Supabase');
  try {
  const [txRes,invRes,memRes,agRes]=await Promise.all([
    supabaseClient.from('transactions').select('*').order('transaction_date',{ascending:true}),
    supabaseClient.from('investors').select('*').order('created_at',{ascending:true}),
    supabaseClient.from('members').select('*').order('created_at',{ascending:true}),
    supabaseClient.from('agreements').select('*,investors(full_name)').order('created_at',{ascending:true})
  ]);
  for (const r of [txRes,invRes,memRes,agRes]) if(r.error) throw r.error;
  state.data.transactions=(txRes.data||[]).map(x=>({id:x.id,type:x.transaction_type==='capital_in'?'capital':x.transaction_type,date:x.transaction_date,note:x.description,amount:Number(x.amount||0),memo:x.notes||'',performedBy:x.performed_by||'',item:x.unit||'',quantity:Number(x.quantity||0)||undefined,investorId:x.investor_id||undefined}));
  state.data.investors=(invRes.data||[]).map(x=>({id:x.id,name:x.full_name,contact:x.contact||'',capital:0}));
  state.data.members=(memRes.data||[]).map(x=>({id:x.id,name:x.name,position:x.position,contact:x.contact||'',status:x.status||'Aktif',notes:x.notes||'',createdAt:x.created_at}));
  state.data.agreements=(agRes.data||[]).map(x=>({id:x.id,number:x.agreement_number||'Belum diberi nomor',date:x.start_date||'',investor:x.investors?.full_name||'',nik1:x.investor_nik||'',addr1:x.investor_address||'',manager:x.manager_name,nik2:x.manager_nik||'',addr2:x.manager_address||'',capital:Number(x.capital_amount||0),duration:x.duration||'',place:x.signing_place||'',pn:x.court_name||''}));
  save();
  setCloudStatus('SUPABASE ONLINE','Data berhasil dibaca dari database Supabase');
  } catch(error) {
    setCloudStatus('DATABASE ERROR','Gagal membaca data Supabase: '+(error?.message||error));
    throw error;
  }
}
function sum(type){return state.data.transactions.filter(x=>x.type===type).reduce((a,x)=>a+Number(x.amount),0)}
function totalCapital(){return sum('capital')+state.data.investors.reduce((a,x)=>a+Number(x.capital||0),0)-state.data.investors.reduce((a,x)=>a+Number(x.capitalRecorded||0),0)}
function investorCapital(inv){
  const name=String(inv.name||'').trim();
  return Number(inv.capital||0)+state.data.transactions.filter(t=>t.type==='capital'&&(t.investorId===inv.id||(!t.investorId&&String(t.note||'').trim()==='Setoran modal investor: '+name))).reduce((a,t)=>a+Number(t.amount||0),0);
}
function cashBalance(){return totalCapital()+sum('sale')-sum('purchase')-sum('expense')}

function livestockQty(item, type) {
  return state.data.transactions
    .filter(x => {
      if (x.type !== type) return false;

      const note = String(x.note || '').toLowerCase();
      const recordedItem = String(x.item || '').toLowerCase();

      const isMentok =
        recordedItem === 'mentok' || note.includes('mentok');

      const isBebek =
        ['bebek', 'itik'].includes(recordedItem) ||
        note.includes('bebek') ||
        note.includes('itik');

      return item === 'mentok' ? isMentok : isBebek;
    })
    .reduce((total, x) => {
      const quantity = Number(x.quantity);

      if (Number.isFinite(quantity) && quantity > 0) {
        return total + quantity;
      }

      const match = String(x.note || '').match(/\d+/);
      return total + (match ? Number(match[0]) : 0);
    }, 0);
}

function stockQty(item){return livestockQty(item,'purchase')-livestockQty(item,'sale')}
function esc(s=''){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function header(title,sub,action=''){return `<div class="page-head"><div><div class="eyebrow">PARTNER CAPITAL / ${state.page}</div><h1>${title}</h1><p class="sub">${sub}</p></div>${action}</div>`}
function render(){ $('#roleName').textContent=state.role==='admin'?'Admin':'Investor';$('#roleDesc').textContent=state.role==='admin'?'Pemilik & pengelola':'Akses lihat laporan';$('#avatar').textContent=state.role==='admin'?'A':'I';$('#adminLogout').hidden=state.role!=='admin';document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.page===state.page));let html='';if(state.page==='dashboard')html=dashboard();if(state.page==='transactions')html=transactions();if(state.page==='cash')html=cash();if(state.page==='investors')html=investors();if(state.page==='members')html=members();if(state.page==='agreement')html=agreement();if(state.page==='reports')html=reports();$('#main').innerHTML=html;}
function dashboard(){
  let income=sum('sale'),purchase=sum('purchase'),expense=sum('expense'),profit=income-purchase-expense;
  let bebek=stockQty('bebek'),mentok=stockQty('mentok'),cash=cashBalance();
  return header('Ringkasan usaha','Pantau posisi usaha, stok ternak, dan arus kas terkini.')+
  `<div class="grid stats">
    <div class="card"><div class="stat-label">Total Penjualan</div><div class="stat-value">${rupiah(income)}</div><div class="stat-foot">Pemasukan penjualan</div></div>
    <div class="card"><div class="stat-label">Total Pembelian</div><div class="stat-value">${rupiah(purchase)}</div><div class="stat-foot">Belanja ternak / barang</div></div>
    <div class="card"><div class="stat-label">Pengeluaran lain</div><div class="stat-value">${rupiah(expense)}</div><div class="stat-foot">Operasional usaha</div></div>
    <div class="card"><div class="stat-label">Saldo kas usaha</div><div class="stat-value" style="color:${cash>=0?'var(--green)':'var(--red)'}">${rupiah(cash)}</div><div class="stat-foot">Termasuk modal masuk</div></div>
  </div>
  <div class="grid stats">
    <div class="card"><div class="stat-label">Stok bebek / itik</div><div class="stat-value">${bebek.toLocaleString('id-ID')} ekor</div><div class="stat-foot">Pembelian dikurangi penjualan</div></div>
    <div class="card"><div class="stat-label">Stok mentok</div><div class="stat-value">${mentok.toLocaleString('id-ID')} ekor</div><div class="stat-foot">Pembelian dikurangi penjualan</div></div>
    <div class="card"><div class="stat-label">Modal masuk</div><div class="stat-value">${rupiah(totalCapital())}</div><div class="stat-foot">Setoran modal investor</div></div>
    <div class="card"><div class="stat-label">Selisih transaksi</div><div class="stat-value" style="color:${profit>=0?'var(--green)':'var(--red)'}">${rupiah(profit)}</div><div class="stat-foot">Penjualan - pembelian - pengeluaran</div></div>
  </div>
  <div class="grid two"><section class="card"><h3 class="section-title">Transaksi terbaru</h3>${tableRows(5)}</section>
  <section class="card"><h3 class="section-title">Posisi usaha</h3>
  <p class="sub">${state.role==='admin'?'Ringkasan dihitung otomatis dari modal dan transaksi yang tersimpan.':'Mode tampilan investor.'}</p>
  <div class="notice" style="margin-top:16px">Stok dihitung dari jumlah ekor pada transaksi pembelian dikurangi penjualan. Saldo kas dihitung dari modal masuk + penjualan - pembelian - pengeluaran. Untuk transaksi lama, jumlah ekor dibaca dari keterangan jika formatnya memuat angka dan jenis ternak.</div>
  <span class="tag">${state.data.transactions.length} transaksi tersimpan di Supabase</span></section></div>`;
}
function tableRows(limit=100){
  let a=[...state.data.transactions].reverse().slice(0,limit);
  const labels={purchase:'Pembelian',sale:'Penjualan',expense:'Pengeluaran',capital:'Modal masuk'};
  return a.length?`<div class="table-wrap"><table><thead><tr><th>Tanggal</th><th>Jenis</th><th>Keterangan</th><th>Pelaksana</th><th>Jumlah</th></tr></thead><tbody>${a.map(x=>`<tr><td>${esc(x.date)}</td><td><span class="tag ${x.type==='expense'?'red':''}">${labels[x.type]||esc(x.type)}</span></td><td>${esc(x.note)}${x.quantity?` (${Number(x.quantity).toLocaleString('id-ID')} ekor ${esc(x.item||'')})`:''}</td><td>${esc(x.performedBy||'-')}</td><td><strong>${rupiah(x.amount)}</strong></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada transaksi. Tambahkan transaksi pertama.</div>';
}
function transactions(){let act=state.role==='admin'?'<button class="btn" onclick="openTransaction()">+ Tambah transaksi</button>':'';return header('Transaksi usaha','Catat pembelian, penjualan, dan seluruh pengeluaran.',act)+`<section class="card"><h3 class="section-title">Riwayat transaksi</h3>${tableRows()}</section>`}
function cash(){
  let cashIn=sum('sale')+totalCapital(),cashOut=sum('purchase')+sum('expense'),balance=cashIn-cashOut;
  return header('Kas & bank','Ringkasan saldo kas termasuk setoran modal investor.')+
  `<div class="grid stats"><div class="card"><div class="stat-label">Kas masuk</div><div class="stat-value">${rupiah(cashIn)}</div><div class="stat-foot">Penjualan + modal</div></div>
  <div class="card"><div class="stat-label">Kas keluar</div><div class="stat-value">${rupiah(cashOut)}</div><div class="stat-foot">Pembelian + operasional</div></div>
  <div class="card"><div class="stat-label">Saldo kas saat ini</div><div class="stat-value" style="color:${balance>=0?'var(--green)':'var(--red)'}">${rupiah(balance)}</div></div>
  <div class="card"><div class="stat-label">Akun kas/bank</div><div class="stat-value">1</div><div class="stat-foot">Kas gabungan demo</div></div></div>
  <div class="notice">Saldo dihitung otomatis: modal masuk + penjualan - pembelian - pengeluaran. Angka ini mengasumsikan seluruh transaksi dibayar tunai dan belum memisahkan kas tunai, rekening bank, piutang, atau utang.</div>`;
}
function investors(){let act=state.role==='admin'?'<button class="btn" onclick="openInvestor()">+ Tambah investor</button>':'';return header('Investor & modal','Kelola identitas investor, setoran modal, dan hak akses.',act)+`<section class="card"><h3 class="section-title">Daftar investor</h3>${state.data.investors.length?`<div class="table-wrap"><table><thead><tr><th>Nama</th><th>Kontak</th><th>Modal</th><th>Status</th></tr></thead><tbody>${state.data.investors.map(x=>`<tr><td><strong>${esc(x.name)}</strong></td><td>${esc(x.contact||'-')}</td><td>${rupiah(investorCapital(x))}</td><td><span class="tag">Aktif</span></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada data investor.</div>'}</section>`}
function members(){
  const act=state.role==='admin'?'<button class="btn" onclick="openMember()">+ Tambah anggota</button>':'';
  const rows=state.data.members.length?`<div class="table-wrap"><table><thead><tr><th>Nama</th><th>Jabatan</th><th>Kontak</th><th>Status</th></tr></thead><tbody>${state.data.members.map((m,i)=>`<tr><td><strong>${esc(m.name)}</strong></td><td>${esc(m.position)}</td><td>${esc(m.contact||'-')}</td><td><span class="tag ${m.status==='Nonaktif'?'red':''}">${esc(m.status||'Aktif')}</span></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada anggota yang terdaftar.</div>';
  return header('Struktur Keanggotaan','Kelola Ketua, Bendahara, dan Anggota yang menjalankan kegiatan usaha.',act)+`<div class="notice">Ketua, Bendahara, dan Anggota dapat menjalankan kegiatan usaha. Pencatatan transaksi di aplikasi tetap hanya dilakukan Admin berdasarkan laporan dan bukti transaksi. Investor dicatat terpisah pada menu Investor & Modal.</div><section class="card"><h3 class="section-title">Daftar keanggotaan</h3>${rows}</section>`;
}
function agreement(){let act=state.role==='admin'?'<button class="btn" onclick="openAgreement()">+ Buat perjanjian</button>':'';return header('Perjanjian kerja sama','Dokumen kerja sama pemilik modal dan pengelola usaha.',act)+`<div class="notice">Template memuat 11 pasal dari naskah yang kamu berikan. Rasio pembagian hasil awal: pemilik modal 60% dan pengelola 40%. Perjanjian yang dihasilkan perlu diperiksa dan ditandatangani para pihak sebelum berlaku.</div><section class="card"><h3 class="section-title">Dokumen perjanjian</h3>${state.data.agreements.length?`<div class="table-wrap"><table><thead><tr><th>Nomor</th><th>Pemilik modal</th><th>Nilai modal</th><th>Tanggal</th><th></th></tr></thead><tbody>${state.data.agreements.map((x,i)=>`<tr><td>${esc(x.number)}</td><td>${esc(x.investor)}</td><td>${rupiah(x.capital)}</td><td>${esc(x.date)}</td><td><button class="btn light" onclick="viewAgreement(${i})">Lihat</button></td></tr>`).join('')}</tbody></table></div>`:'<div class="empty">Belum ada perjanjian yang dibuat.</div>'}</section>`}
function reports(){
  let p=sum('sale')-sum('purchase')-sum('expense');
  return header('Laporan keuangan','Rekap pemasukan, pengeluaran, modal, dan hasil usaha.')+
  `<section class="card"><h3 class="section-title">Rekap keseluruhan</h3><div class="table-wrap"><table><tbody>
  <tr><td>Total modal masuk</td><td class="right"><strong>${rupiah(totalCapital())}</strong></td></tr>
  <tr><td>Total pemasukan penjualan</td><td class="right"><strong>${rupiah(sum('sale'))}</strong></td></tr>
  <tr><td>Total pembelian</td><td class="right">${rupiah(sum('purchase'))}</td></tr>
  <tr><td>Total pengeluaran operasional</td><td class="right">${rupiah(sum('expense'))}</td></tr>
  <tr><td>Saldo kas saat ini</td><td class="right"><strong>${rupiah(cashBalance())}</strong></td></tr>
  <tr><td><strong>Selisih transaksi sementara</strong></td><td class="right"><strong>${rupiah(p)}</strong></td></tr>
  </tbody></table></div><p class="muted">Saldo kas memasukkan modal. Selisih transaksi bukan laba bersih final; perhitungan laba perlu memperhitungkan harga pokok stok akhir, piutang, utang, dan penyesuaian lain.</p></section>`;
}
function adminLogin(){
  if(state.role==='admin'){
    state.page='dashboard';
    render();
    return;
  }

  modal('Masuk Admin',`<p class="sub" style="margin-bottom:14px">Masuk menggunakan akun Admin PARTNER CAPITAL.</p>
    <div class="field"><label>Email Admin</label><input id="adminEmail" type="email" autocomplete="username" placeholder="Masukkan email" onkeydown="if(event.key==='Enter')checkAdminPassword()"></div>
    <div class="field"><label>Password Admin</label><input id="adminPassword" type="password" autocomplete="current-password" placeholder="Masukkan password" onkeydown="if(event.key==='Enter')checkAdminPassword()"></div>
    <div class="notice">Login diverifikasi melalui Supabase. Gunakan email dan password akun yang sudah dibuat di Supabase Authentication.</div>`,
    'checkAdminPassword()');
  setTimeout(()=>$('#adminEmail')?.focus(),50);
}

async function checkAdminPassword(){
  const email=$('#adminEmail')?.value.trim()||'';
  const password=$('#adminPassword')?.value||'';

  if(!email||!password){
    alert('Email dan password wajib diisi.');
    return;
  }

  try {
    const {data:loginData,error:loginError}=await window.supabaseClient.auth.signInWithPassword({email,password});
    if(loginError){
      console.error('PARTNER CAPITAL - LOGIN ERROR:',loginError);
      alert('Login Supabase gagal: '+loginError.message);
      return;
    }

    const userId=loginData?.user?.id;
    if(!userId){
      alert('Login berhasil tetapi ID pengguna tidak diterima dari Supabase.');
      return;
    }

    console.log('PARTNER CAPITAL - LOGIN USER ID:',userId);

    const {data:profile,error:profileError}=await window.supabaseClient
      .from('profiles')
      .select('role')
      .eq('id',userId)
      .maybeSingle();

    console.log('PARTNER CAPITAL - PROFILE DATA:',profile);
    console.log('PARTNER CAPITAL - PROFILE ERROR:',profileError);

    if(profileError){
      alert('Login berhasil, tetapi data profil gagal dibaca. Detail: '+profileError.message+' (kode: '+(profileError.code||'tidak tersedia')+'). Sesi login dipertahankan sementara untuk pemeriksaan.');
      return;
    }

    if(!profile){
      alert('Login berhasil, tetapi baris profil untuk ID '+userId+' tidak ditemukan pada tabel profiles.');
      return;
    }

    if(profile.role!=='admin'){
      alert('Profil ditemukan, tetapi role yang terbaca adalah "'+(profile.role||'kosong')+'", bukan "admin".');
      return;
    }

    state.role='admin';
    state.page='dashboard';
    try { await loadCloudData(); } catch(loadError) { alert('Login berhasil, tetapi sinkronisasi data gagal: '+loadError.message); }
    closeModal();
    render();
  } catch(err) {
    console.error('PARTNER CAPITAL - LOGIN PROCESS ERROR:',err);
    alert('Terjadi kesalahan saat proses login: '+(err?.message||err));
  }
}

async function logoutAdmin(){
  const {error}=await window.supabaseClient.auth.signOut();
  if(error) alert('Gagal keluar: '+error.message);
  state.role='investor';
  state.page='dashboard';
  state.data={transactions:[],investors:[],agreements:[],members:[]};
  render();
}

async function restoreAdminSession(){
  try{
    const {data,error}=await window.supabaseClient.auth.getSession();
    if(error||!data.session) return;

    const userId=data.session.user.id;
    const {data:profile,error:profileError}=await window.supabaseClient
      .from('profiles')
      .select('role')
      .eq('id',userId)
      .single();

    if(!profileError&&profile?.role==='admin'){
      state.role='admin';
      await loadCloudData();
    }
  }catch(error){
    console.error('Gagal memulihkan sesi Admin:',error);
  }
}
let modalSaveInFlight=false;
function modal(title,body,submit){const handler=String(submit).replace(/\(\)\s*$/,'');$('#modalRoot').innerHTML=`<div class="modal-backdrop" onclick="if(event.target===this)closeModal()"><div class="modal"><h2>${title}</h2>${body}<div class="modal-actions"><button class="btn light" onclick="closeModal()">Batal</button><button class="btn" id="modalSaveBtn" onclick="runModalSave(${handler})">Simpan</button></div></div></div>`}
async function runModalSave(handler){if(modalSaveInFlight)return;const btn=$('#modalSaveBtn');if(!btn)return;modalSaveInFlight=true;btn.disabled=true;btn.textContent='Menyimpan...';try{await handler()}catch(error){console.error('Gagal menyimpan:',error);alert('Terjadi kesalahan saat menyimpan: '+(error?.message||error))}finally{modalSaveInFlight=false;const current=$('#modalSaveBtn');if(current){current.disabled=false;current.textContent='Simpan'}}}
function closeModal(){modalSaveInFlight=false;$('#modalRoot').innerHTML=''}
function openTransaction(){
  if(state.role!=='admin')return;
  modal('Tambah transaksi',`<div class="form-grid">
  <div class="field"><label>Jenis transaksi</label><select id="txType" onchange="toggleLivestockFields()"><option value="purchase">Pembelian</option><option value="expense">Pengeluaran</option><option value="sale">Penjualan</option></select></div>
  <div class="field"><label>Tanggal</label><input id="txDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div></div>
  <div class="field"><label>Keterangan</label><input id="txNote" placeholder="Contoh: pembelian 10 ekor bebek"></div><div class="field"><label>Pelaksana kegiatan</label><input id="txPerformer" list="memberNames" placeholder="Nama anggota yang melakukan kegiatan"><datalist id="memberNames">${state.data.members.map(m=>`<option value="${esc(m.name)}">`).join('')}</datalist></div>
  <div class="form-grid" id="livestockFields">
    <div class="field"><label>Jenis ternak</label><select id="txItem"><option value="bebek">Bebek / itik</option><option value="mentok">Mentok</option></select></div>
    <div class="field"><label>Jumlah ekor</label><input id="txQuantity" type="number" min="1" step="1" placeholder="Contoh: 10"></div>
  </div>
  <div class="field"><label>Jumlah rupiah</label><input id="txAmount" type="number" min="1" placeholder="0"></div>
  <div class="field"><label>Catatan tambahan</label><textarea id="txMemo" placeholder="Pemasok, pembeli, bukti transaksi, dll."></textarea></div>`,
  'saveTransaction()');
  toggleLivestockFields();
}
function toggleLivestockFields(){
  const type=$('#txType')?.value;
  const fields=$('#livestockFields');
  if(fields)fields.style.display=(type==='purchase'||type==='sale')?'grid':'none';
}
async function saveTransaction(){
  let type=$('#txType').value,amount=Number($('#txAmount').value),note=$('#txNote').value.trim();
  let item=$('#txItem')?.value||'',quantity=Number($('#txQuantity')?.value||0);
  if(!amount||amount<=0||!note)return alert('Isi keterangan dan jumlah transaksi.');
  if((type==='purchase'||type==='sale')&&(!Number.isInteger(quantity)||quantity<=0))return alert('Isi jumlah ekor ternak dengan angka bulat lebih dari 0.');
  if(type==='sale'&&quantity>stockQty(item))return alert('Stok '+item+' tidak cukup. Stok tersedia: '+stockQty(item)+' ekor.');
  const row={transaction_date:$('#txDate').value,transaction_type:type,description:note,amount,notes:$('#txMemo').value,performed_by:$('#txPerformer')?.value.trim()||'',unit:(type==='purchase'||type==='sale')?item:null,quantity:(type==='purchase'||type==='sale')?quantity:null,created_by:(await supabaseClient.auth.getUser()).data.user?.id||null};
  const {data,error}=await supabaseClient.from('transactions').insert(row).select().single();
  if(error)return alert('Gagal menyimpan transaksi ke database: '+error.message);
  await writeAudit('transactions',data.id,'INSERT',data);
  await loadCloudData();closeModal();render();
}
function openInvestor(){modal('Tambah investor',`<div class="field"><label>Nama lengkap</label><input id="invName"></div><div class="field"><label>Kontak</label><input id="invContact" placeholder="Email atau nomor HP"></div><div class="field"><label>Modal awal (Rp)</label><input id="invCapital" type="number" min="0"></div><div class="notice">Pembuatan akun login investor dan pengaturan password dilakukan setelah koneksi server online disiapkan.</div>`,'saveInvestor()')}
async function saveInvestor(){
  let name=$('#invName').value.trim(),capital=Number($('#invCapital').value||0);
  if(!name)return alert('Nama investor wajib diisi.');
  if(capital<0)return alert('Modal tidak boleh negatif.');
  const {data:investor,error}=await supabaseClient.from('investors').insert({full_name:name,contact:$('#invContact').value.trim(),active:true}).select().single();
  if(error)return alert('Gagal menyimpan investor: '+error.message);
  await writeAudit('investors',investor.id,'INSERT',investor);
  if(capital>0){
    const {data:tx,error:txError}=await supabaseClient.from('transactions').insert({transaction_date:new Date().toISOString().slice(0,10),transaction_type:'capital_in',description:'Setoran modal investor: '+name,amount:capital,notes:'Modal awal investor',investor_id:investor.id,created_by:(await supabaseClient.auth.getUser()).data.user?.id||null}).select().single();
    if(txError)return alert('Investor tersimpan, tetapi setoran modal gagal disimpan: '+txError.message);
    await writeAudit('transactions',tx.id,'INSERT',tx);
  }
  await loadCloudData();closeModal();render();
}
function openMember(){
  if(state.role!=='admin')return;
  modal('Tambah anggota',`<div class="field"><label>Nama lengkap</label><input id="memName" required></div><div class="field"><label>Jabatan</label><select id="memPosition"><option value="Ketua">Ketua</option><option value="Bendahara">Bendahara</option><option value="Anggota">Anggota</option></select></div><div class="field"><label>Kontak</label><input id="memContact" placeholder="Nomor HP atau email"></div><div class="field"><label>Status</label><select id="memStatus"><option>Aktif</option><option>Nonaktif</option></select></div><div class="field"><label>Catatan</label><textarea id="memNotes" placeholder="Tugas atau keterangan tambahan"></textarea></div><div class="notice">Jabatan keanggotaan terpisah dari status investor. Satu orang boleh tercatat sebagai anggota sekaligus investor.</div>`,'saveMember()');
}
async function saveMember(){
  if(state.role!=='admin')return;
  const name=$('#memName').value.trim();
  if(!name)return alert('Nama anggota wajib diisi.');
  // Cegah anggota dengan nama yang sama tercatat dua kali.
  const {data:existing,error:checkError}=await supabaseClient.from('members').select('id').ilike('name',name).limit(1);
  if(checkError)return alert('Gagal memeriksa anggota yang sudah terdaftar: '+checkError.message);
  if(existing?.length)return alert('Nama anggota ini sudah terdaftar. Periksa daftar keanggotaan sebelum menyimpan lagi.');
  const row={name,position:$('#memPosition').value,contact:$('#memContact').value.trim(),status:$('#memStatus').value,notes:$('#memNotes').value.trim()};
  const {data,error}=await supabaseClient.from('members').insert(row).select().single();
  if(error)return alert('Gagal menyimpan anggota: '+error.message);
  await writeAudit('members',data.id,'INSERT',data);
  await loadCloudData();closeModal();render();
}

const clauses=[['PASAL 1','MAKSUD DAN TUJUAN KERJA SAMA',['PIHAK PERTAMA menyediakan dana sebagai modal pengembangan usaha.','PIHAK KEDUA bertanggung jawab atas pengelolaan, pengembangan, operasional, dan pelaksanaan kegiatan usaha.','Kerja sama ini bertujuan memperoleh keuntungan usaha secara bersama-sama berdasarkan prinsip transparansi, kejujuran, dan kesepakatan kedua belah pihak.']],['PASAL 2','NILAI MODAL DAN PENGGUNAAN DANA',['PIHAK PERTAMA menyerahkan modal sebesar Rp {modal} ({terbilang} rupiah).','Dana digunakan khusus untuk kepentingan pengembangan usaha yang telah disepakati.','PIHAK KEDUA wajib menggunakan dana secara bertanggung jawab dan tidak diperbolehkan menggunakan dana untuk kepentingan pribadi.','Setiap penggunaan dana harus dapat dipertanggungjawabkan melalui bukti transaksi atau laporan keuangan.','Penambahan modal wajib mendapatkan persetujuan kedua belah pihak secara tertulis.']],['PASAL 3','TANGGUNG JAWAB PARA PIHAK',['PIHAK PERTAMA: Menyediakan modal sesuai kesepakatan. Berhak memperoleh laporan perkembangan usaha. Berhak mengetahui penggunaan dana dan kondisi keuangan usaha. Berhak menerima pembagian keuntungan sesuai kesepakatan.','PIHAK KEDUA: Mengelola dan mengembangkan usaha secara profesional. Bertanggung jawab terhadap kegiatan operasional. Menjaga keamanan dan penggunaan modal. Memberikan laporan keuangan secara berkala. Tidak diperbolehkan mengalihkan dana untuk kegiatan di luar kesepakatan tanpa persetujuan tertulis PIHAK PERTAMA.']],['PASAL 4','SISTEM PEMBAGIAN KEUNTUNGAN',['Keuntungan yang dibagikan adalah keuntungan bersih usaha setelah dikurangi biaya operasional, kewajiban usaha, pajak, dan biaya lain yang sah serta dapat dipertanggungjawabkan.','PIHAK PERTAMA (Pemilik Modal): 60%.','PIHAK KEDUA (Pengelola Usaha): 40%.','Pembagian keuntungan dilakukan setiap bulan atau sesuai kesepakatan kedua belah pihak.','Apabila keuntungan tidak dibagikan seluruhnya, sebagian dapat disimpan sebagai dana pengembangan usaha berdasarkan persetujuan bersama.','Tidak ada keuntungan tetap atau imbal hasil yang dijamin. Pembagian hasil mengikuti keuntungan nyata yang diperoleh usaha.']],['PASAL 5','KERUGIAN DAN RISIKO USAHA',['Para pihak memahami bahwa setiap kegiatan usaha memiliki risiko kerugian.','Kerugian usaha normal yang bukan disebabkan oleh kesalahan atau kelalaian pengelola menjadi risiko investasi dan diperhitungkan sesuai kesepakatan pembagian risiko berdasarkan kontribusi modal.','Kerugian akibat penipuan, penggelapan, penyalahgunaan dana, kesengajaan, atau kelalaian berat PIHAK KEDUA menjadi tanggung jawab PIHAK KEDUA sepanjang dapat dibuktikan.','PIHAK KEDUA tidak berkewajiban menjamin pengembalian modal apabila terjadi kerugian bisnis normal di luar kesalahan atau kelalaiannya.']],['PASAL 6','LAPORAN DAN TRANSPARANSI KEUANGAN',['PIHAK KEDUA wajib memberikan laporan keuangan dan perkembangan usaha setiap bulan.','Laporan setidaknya mencakup: Total pemasukan. Total pengeluaran. Posisi modal. Keuntungan atau kerugian. Saldo kas usaha. Perkembangan kegiatan usaha.','PIHAK PERTAMA berhak melakukan pemeriksaan terhadap catatan keuangan dengan pemberitahuan terlebih dahulu.','Seluruh transaksi usaha wajib dicatat dan dapat ditelusuri.']],['PASAL 7','JANGKA WAKTU KERJA SAMA',['Perjanjian berlaku selama {durasi}, terhitung sejak tanggal ditandatangani.','Perpanjangan kerja sama dilakukan berdasarkan persetujuan kedua belah pihak.','Evaluasi kerja sama dilakukan setiap tiga bulan atau sesuai kebutuhan.']],['PASAL 8','PENGAKHIRAN KERJA SAMA DAN PENGEMBALIAN MODAL',['Salah satu pihak dapat mengajukan pengakhiran kerja sama dengan pemberitahuan tertulis minimal 30 hari sebelumnya.','Sebelum pengakhiran, seluruh kewajiban usaha harus dihitung dan diselesaikan.','Pengembalian modal dilakukan berdasarkan hasil perhitungan aset, kas, kewajiban, dan nilai usaha pada saat penyelesaian.','Pengembalian modal tidak boleh dianggap sebagai jaminan nominal penuh apabila usaha mengalami kerugian normal.','Tata cara likuidasi dan pembagian sisa aset harus disepakati dan dituangkan dalam berita acara penyelesaian.']],['PASAL 9','LARANGAN',['Kedua belah pihak dilarang: Melakukan tindakan yang merugikan usaha secara sengaja. Menggunakan dana usaha tanpa kepentingan yang jelas. Memberikan informasi keuangan palsu. Mengalihkan hak dan kewajiban kerja sama kepada pihak lain tanpa persetujuan tertulis. Melakukan tindakan yang bertentangan dengan hukum.']],['PASAL 10','PENYELESAIAN PERSELISIHAN',['Apabila terjadi perselisihan, kedua belah pihak sepakat mengutamakan musyawarah untuk mencapai penyelesaian.','Apabila musyawarah tidak mencapai kesepakatan, perselisihan diselesaikan melalui mekanisme hukum yang berlaku di Republik Indonesia.','Para pihak sepakat memilih domisili hukum di Pengadilan Negeri {pn}, sepanjang sesuai ketentuan hukum yang berlaku.']],['PASAL 11','PENUTUP',['Perjanjian ini dibuat secara sadar, tanpa paksaan, tekanan, atau pengaruh dari pihak mana pun.','Setiap perubahan perjanjian wajib dibuat secara tertulis dan disetujui kedua belah pihak.','Perjanjian dibuat dalam dua rangkap yang memiliki kekuatan hukum yang sama.','Kedua belah pihak menyatakan telah membaca, memahami, dan menyetujui seluruh isi perjanjian.']]];
function openAgreement(){modal('Buat perjanjian kerja sama',`<div class="form-grid"><div class="field"><label>Nomor perjanjian</label><input id="agNo" placeholder="001/PKS/PC/2026"></div><div class="field"><label>Tanggal</label><input id="agDate" type="date" value="${new Date().toISOString().slice(0,10)}"></div><div class="field"><label>Nama pemilik modal</label><input id="agInvestor"></div><div class="field"><label>NIK pemilik modal</label><input id="agNik1"></div><div class="field"><label>Alamat pemilik modal</label><input id="agAddr1"></div><div class="field"><label>Nama pengelola (kamu)</label><input id="agManager"></div><div class="field"><label>NIK pengelola</label><input id="agNik2"></div><div class="field"><label>Alamat pengelola</label><input id="agAddr2"></div><div class="field"><label>Nilai modal (Rp)</label><input id="agCapital" type="number"></div><div class="field"><label>Jangka waktu</label><input id="agDuration" placeholder="12 bulan"></div><div class="field"><label>Tempat perjanjian</label><input id="agPlace"></div><div class="field"><label>Pengadilan Negeri</label><input id="agPn"></div></div><div class="notice">Rasio bagi hasil di template ini mengikuti naskah: 60% pemilik modal dan 40% pengelola. Pastikan seluruh data benar sebelum dicetak dan ditandatangani.</div>`,'saveAgreement()')}
async function saveAgreement(){let investor=$('#agInvestor').value.trim(),capital=Number($('#agCapital').value);if(!investor||!capital||!$('#agManager').value.trim())return alert('Isi nama investor, nama pengelola, dan modal.');
  let {data:inv,error:invError}=await supabaseClient.from('investors').select('id').eq('full_name',investor).limit(1).maybeSingle();
  if(invError)return alert('Gagal mencari investor: '+invError.message);
  if(!inv)return alert('Nama investor belum terdaftar di menu Investor & Modal. Tambahkan investor terlebih dahulu.');
  const row={agreement_number:$('#agNo').value||'Belum diberi nomor',investor_id:inv.id,investor_nik:$('#agNik1').value,investor_address:$('#agAddr1').value,manager_name:$('#agManager').value,manager_nik:$('#agNik2').value,manager_address:$('#agAddr2').value,capital_amount:capital,profit_investor_pct:60,profit_manager_pct:40,start_date:$('#agDate').value||null,duration:$('#agDuration').value||'……',signing_place:$('#agPlace').value||'……',court_name:$('#agPn').value||'……',status:'draft',created_by:(await supabaseClient.auth.getUser()).data.user?.id||null};
  const {data,error}=await supabaseClient.from('agreements').insert(row).select().single();if(error)return alert('Gagal menyimpan perjanjian: '+error.message);await writeAudit('agreements',data.id,'INSERT',data);await loadCloudData();closeModal();render();}
function agreementHTML(x){let fmt=rupiah(x.capital);return `<h3>PERJANJIAN KERJA SAMA PENGEMBANGAN DANA DAN PEMBAGIAN HASIL USAHA</h3><p>Nomor: ${esc(x.number)}</p><p>Pada hari ini, tanggal ${esc(x.date)}, bertempat di ${esc(x.place)}, telah dibuat dan disepakati perjanjian kerja sama oleh:</p><p><b>PIHAK PERTAMA (PEMILIK MODAL)</b><br>Nama: ${esc(x.investor)}<br>NIK: ${esc(x.nik1)}<br>Alamat: ${esc(x.addr1)}</p><p>Selanjutnya disebut PIHAK PERTAMA.</p><p><b>PIHAK KEDUA (PENGELOLA USAHA)</b><br>Nama: ${esc(x.manager)}<br>NIK: ${esc(x.nik2)}<br>Alamat: ${esc(x.addr2)}</p><p>Kedua belah pihak sepakat mengadakan kerja sama pengembangan dana untuk menjalankan dan mengembangkan kegiatan usaha dengan ketentuan berikut.</p>${clauses.map((c)=>`<h4>${c[0]}<br>${c[1]}</h4>${c[2].map(t=>`<p>${esc(t.replace('{modal}',fmt).replace('{terbilang}','........................').replace('{durasi}',x.duration).replace('{pn}',x.pn))}</p>`).join('')}`).join('')}<p>Demikian perjanjian ini dibuat untuk dilaksanakan dengan penuh tanggung jawab.</p><div style="display:flex;justify-content:space-between;margin-top:35px"><div>PIHAK PERTAMA<br>Pemilik Modal<br><br><br>Materai sesuai ketentuan<br><br>(${esc(x.investor)})</div><div>PIHAK KEDUA<br>Pengelola Usaha<br><br><br><br>(${esc(x.manager)})</div></div><p style="margin-top:30px">SAKSI 1 (........................) &nbsp;&nbsp; SAKSI 2 (........................)</p>`}
function viewAgreement(i){let x=state.data.agreements[i];$('#modalRoot').innerHTML=`<div class="modal-backdrop" onclick="if(event.target===this)closeModal()"><div class="modal" style="width:min(850px,100%)"><div class="agreement" id="printArea">${agreementHTML(x)}</div><div class="modal-actions"><button class="btn light" onclick="closeModal()">Tutup</button><button class="btn" onclick="printAgreement()">Cetak / Simpan PDF</button></div></div></div>`}
function printAgreement(){let content=$('#printArea').innerHTML,w=window.open('','_blank');w.document.write(`<html><head><title>Perjanjian PARTNER CAPITAL</title><style>body{font:12pt/1.5 Arial;padding:25mm;color:#111}h3{text-align:center;font-size:14pt}h4{margin:18px 0 5px}p{margin:5px 0}</style></head><body>${content}</body></html>`);w.document.close();w.focus();w.print()}
document.querySelectorAll('.nav').forEach(b=>b.addEventListener('click',()=>{if(b.dataset.page==='admin'){adminLogin();return;}state.page=b.dataset.page;render()}));$('#adminLogout').addEventListener('click',logoutAdmin);restoreAdminSession().catch(e=>console.error('Gagal memuat data cloud:',e)).finally(render);
