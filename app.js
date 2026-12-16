// app.js — logika aplikasi ABSENMURID
import {
  auth, db,
  signInWithEmailAndPassword, signOut, sendPasswordResetEmail,
  setPersistence, browserLocalPersistence, browserSessionPersistence,
  onAuthStateChanged,
  doc, getDoc, serverTimestamp
} from "./firebase.js";

// ---------- HELPERS ----------
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const svgIcon = (d, cls='') => `<svg class="${cls}" viewBox="0 0 24 24"><path d="${d}"/></svg>`;
const todayISO = () => new Date().toISOString().slice(0,10);
const fmtTanggal = iso => new Date(iso+'T00:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'long',year:'numeric'});

function showMsg(text, type='error'){
  const el = $('#loginMsg');
  el.textContent = text;
  el.className = 'msg show ' + type;
}

// ---------- STATE ----------
const state = {
  user: null, role: null, selectedRole: 'siswa', page: 'dashboard',
  attendance: {}
};

// ---------- DATA DEMO (fallback jika Firestore belum diisi) ----------
const DATA = {
  school: 'SMA Negeri 1 Nusantara',
  siswa: [
    {nis:'2024001', nama:'Budi Santoso',   kelas:'XII IPA 1', jk:'L', status:'Aktif'},
    {nis:'2024002', nama:'Citra Lestari',  kelas:'XII IPA 1', jk:'P', status:'Aktif'},
    {nis:'2024003', nama:'Dimas Prakoso',  kelas:'XII IPA 1', jk:'L', status:'Aktif'},
    {nis:'2024004', nama:'Eka Putri',      kelas:'XII IPA 1', jk:'P', status:'Aktif'},
    {nis:'2024005', nama:'Fajar Nugroho',  kelas:'XII IPA 2', jk:'L', status:'Aktif'},
    {nis:'2024006', nama:'Gita Permata',   kelas:'XII IPA 2', jk:'P', status:'Aktif'},
    {nis:'2024007', nama:'Hendra Wijaya',  kelas:'XII IPA 2', jk:'L', status:'Cuti'},
    {nis:'2024008', nama:'Indah Sari',     kelas:'XII IPS 1', jk:'P', status:'Aktif'}
  ],
  guru: [
    {nip:'19850412', nama:'Siti Rahma, S.Pd',   mapel:'Matematika',       kelas:'XII IPA 1', status:'Aktif'},
    {nip:'19870123', nama:'Ahmad Fauzi, M.Pd',  mapel:'Fisika',           kelas:'XII IPA 2', status:'Aktif'},
    {nip:'19900211', nama:'Dewi Kartika, S.S',  mapel:'Bahasa Indonesia', kelas:'XII IPS 1', status:'Aktif'},
    {nip:'19861103', nama:'Rudi Hartono, S.Kom',mapel:'Informatika',      kelas:'XII IPA 1', status:'Aktif'}
  ],
  kelas: [
    {id:'XII IPA 1', wali:'Siti Rahma, S.Pd',   jumlah:32, ruang:'R-101'},
    {id:'XII IPA 2', wali:'Ahmad Fauzi, M.Pd',  jumlah:30, ruang:'R-102'},
    {id:'XII IPS 1', wali:'Dewi Kartika, S.S',  jumlah:28, ruang:'R-103'},
    {id:'XI IPA 1',  wali:'Rudi Hartono, S.Kom',jumlah:31, ruang:'R-201'}
  ],
  notifikasi: [
    {judul:'Jadwal Ujian Akhir Semester', isi:'Ujian akhir semester dimulai 25 Mei 2024.', tgl:'15 Mei 2024'},
    {judul:'Rekap Absensi Mingguan', isi:'Rekap absensi pekan ini telah tersedia di menu Laporan.', tgl:'12 Mei 2024'},
    {judul:'Batas Pengumpulan Proyek', isi:'Proyek akhir tahun jatuh tempo 30 Mei 2024.', tgl:'10 Mei 2024'}
  ],
  log: [
    {waktu:'20 Mei 2024 08:12', user:'admin', aksi:'Login berhasil', ip:'10.0.0.12'},
    {waktu:'20 Mei 2024 08:05', user:'guru',  aksi:'Input absensi XII IPA 1', ip:'10.0.0.21'},
    {waktu:'19 Mei 2024 15:40', user:'admin', aksi:'Tambah siswa baru', ip:'10.0.0.12'},
    {waktu:'19 Mei 2024 09:22', user:'guru',  aksi:'Edit data kelas', ip:'10.0.0.21'}
  ],
  kalender: { bulan:'Mei 2024', offset:2, hari:31, hariIni:20 }
};

// ---------- NAVIGASI PER ROLE ----------
const NAV = {
  admin: [
    {id:'dashboard', label:'Dashboard', icon:'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z'},
    {id:'absensi',   label:'Absensi',   icon:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z'},
    {id:'siswa',     label:'Data Siswa', icon:'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'},
    {id:'guru',      label:'Data Guru',  icon:'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z'},
    {id:'kelas',     label:'Manajemen Kelas', icon:'M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-1 9H9V9h10v2zm-4 4H9v-2h6v2zm4-8H9V5h10v2z'},
    {id:'kalender',  label:'Kalender Akademik', icon:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z'},
    {id:'laporan',   label:'Laporan Absensi', icon:'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z'},
    {id:'notifikasi',label:'Notifikasi', icon:'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z'},
    {id:'log',       label:'Log Aktivitas', icon:'M13 3c-4.97 0-9 4.03-9 9H1l3.89 3.89.07.14L9 12H6c0-3.87 3.13-7 7-7s7 3.13 7 7-3.13 7-7 7c-1.93 0-3.68-.79-4.94-2.06l-1.42 1.42C8.27 19.99 10.51 21 13 21c4.97 0 9-4.03 9-9s-4.03-9-9-9zm-1 5v5l4.28 2.54.72-1.21-3.5-2.08V8H12z'},
    {id:'pengaturan',label:'Pengaturan', icon:'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'}
  ],
  guru: [
    {id:'dashboard', label:'Dashboard', icon:'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z'},
    {id:'absensi',   label:'Absensi',   icon:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11zM7 10h5v5H7z'},
    {id:'siswa',     label:'Data Siswa', icon:'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z'},
    {id:'laporan',   label:'Laporan Absensi', icon:'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z'},
    {id:'notifikasi',label:'Notifikasi', icon:'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z'},
    {id:'pengaturan',label:'Pengaturan', icon:'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'}
  ],
  siswa: [
    {id:'dashboard', label:'Dashboard', icon:'M3 13h8V3H3v10zm0 8h8v-6H3v6zm10 0h8V11h-8v10zm0-18v6h8V3h-8z'},
    {id:'riwayat',   label:'Riwayat Absensi', icon:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z'},
    {id:'notifikasi',label:'Notifikasi', icon:'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z'},
    {id:'pengaturan',label:'Pengaturan', icon:'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z'}
  ]
};

// ---------- FIREBASE AUTH + FIRESTORE ROLE ----------
// Alur:
// 1. signInWithEmailAndPassword
// 2. Ambil dokumen users/{uid} dari Firestore
// 3. Verifikasi field role di dokumen == role yang dipilih (atau minimal izin akses)
// 4. Role dari Firestore menjadi sumber kebenaran — bukan tombol frontend.
async function firebaseLogin(email, password, requestedRole){
  await signInWithEmailAndPassword(auth, email, password);
  const uid = auth.currentUser.uid;
  const snap = await getDoc(doc(db, 'users', uid));
  if(!snap.exists()){
    await signOut(auth);
    throw new Error('Profil pengguna tidak ditemukan di database. Hubungi admin.');
  }
  const profile = snap.data();
  const dbRole = (profile.role || '').toLowerCase();
  if(!dbRole){
    await signOut(auth);
    throw new Error('Role pengguna tidak diatur di database.');
  }
  if(requestedRole && dbRole !== requestedRole){
    await signOut(auth);
    throw new Error(`Akun ini terdaftar sebagai ${dbRole.toUpperCase()}, bukan ${requestedRole.toUpperCase()}.`);
  }
  return {
    uid,
    email: profile.email || email,
    role: dbRole,
    name: profile.name || email,
    kelas: profile.kelas || '—',
    extra: profile.nis || profile.nip || '—'
  };
}

function mapFirebaseError(code){
  const map = {
    'auth/invalid-credential': 'Email atau password salah.',
    'auth/user-not-found': 'Akun tidak ditemukan.',
    'auth/wrong-password': 'Password salah.',
    'auth/invalid-email': 'Format email tidak valid.',
    'auth/too-many-requests': 'Terlalu banyak percobaan. Coba lagi nanti.',
    'auth/network-request-failed': 'Koneksi jaringan bermasalah.',
    'auth/user-disabled': 'Akun dinonaktifkan. Hubungi admin.'
  };
  return map[code] || 'Login gagal. Periksa kredensial Anda.';
}

// ---------- LOGIN UI ----------
let loginBusy = false;

document.querySelectorAll('.role').forEach(btn => {
  btn.addEventListener('click', () => {
    if(loginBusy) return;
    document.querySelectorAll('.role').forEach(b => {
      b.classList.remove('active');
      b.setAttribute('aria-selected','false');
    });
    btn.classList.add('active');
    btn.setAttribute('aria-selected','true');
    state.selectedRole = btn.dataset.role;
  });
});

$('#togglePw').addEventListener('click', () => {
  const inp = $('#password');
  const isPw = inp.type === 'password';
  inp.type = isPw ? 'text' : 'password';
  $('#togglePw').setAttribute('aria-label', isPw ? 'Sembunyikan password' : 'Tampilkan password');
});

$('#forgotBtn').addEventListener('click', async () => {
  const email = $('#email').value.trim();
  if(!email){ showMsg('Isi email terlebih dahulu untuk meminta reset password.', 'info'); return; }
  try{
    await sendPasswordResetEmail(auth, email);
    showMsg(`Tautan reset password dikirim ke ${email}. Periksa kotak masuk.`, 'ok');
  }catch(err){
    showMsg(mapFirebaseError(err.code), 'error');
  }
});

$('#helpBtn').addEventListener('click', () => {
  showMsg('Bantuan: pastikan email dan peran sesuai data akun di sekolah. Hubungi admin TU untuk reset akun.', 'info');
});

$('#loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  if(loginBusy) return;

  const email = $('#email').value.trim();
  const password = $('#password').value;
  const boxEmail = $('#boxEmail'), boxPass = $('#boxPass');

  boxEmail.classList.remove('err'); boxPass.classList.remove('err');

  if(!email){ boxEmail.classList.add('err'); showMsg('Email wajib diisi.', 'error'); return; }
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){ boxEmail.classList.add('err'); showMsg('Format email tidak valid.', 'error'); return; }
  if(!password){ boxPass.classList.add('err'); showMsg('Password wajib diisi.', 'error'); return; }
  if(password.length < 6){ boxPass.classList.add('err'); showMsg('Password minimal 6 karakter.', 'error'); return; }

  loginBusy = true;
  const btn = $('#loginBtn');
  btn.disabled = true;
  btn.innerHTML = '<span class="spinner"></span><span>Memverifikasi...</span>';
  $('#loginMsg').className = 'msg';

  try{
    const remember = $('#remember').checked;
    await setPersistence(auth, remember ? browserLocalPersistence : browserSessionPersistence);

    const user = await firebaseLogin(email, password, state.selectedRole);

    showMsg(`Login berhasil. Selamat datang, ${user.name}.`, 'ok');
    setTimeout(() => { enterApp(user); }, 650);
  }catch(err){
    boxPass.classList.add('err');
    showMsg(err.code ? mapFirebaseError(err.code) : (err.message || 'Login gagal.'), 'error');
    btn.disabled = false;
    btn.innerHTML = '<span id="loginBtnText">MASUK</span>';
    loginBusy = false;
  }
});

// ---------- SESI ----------
function enterApp(user){
  state.user = user;
  state.role = user.role;
  state.page = 'dashboard';
  $('#loginView').classList.add('hidden');
  $('#appView').classList.remove('hidden');

  $('#brandSchool').textContent = DATA.school;
  $('#sbSchool').textContent = DATA.school;
  $('#userName').textContent = user.name;
  $('#userRole').textContent = user.role.toUpperCase() + ' • ' + user.kelas;
  $('#userAvatar').textContent = user.name.split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();

  renderNav();
  renderPage('dashboard');
  loginBusy = false;
}

async function logout(){
  try{ await signOut(auth); }catch{}
  state.user = null; state.role = null; state.page = 'dashboard';
  $('#appView').classList.add('hidden');
  $('#loginView').classList.remove('hidden');
  $('#password').value = '';
  $('#loginMsg').className = 'msg';
  $('#loginBtn').disabled = false;
  $('#loginBtn').innerHTML = '<span id="loginBtnText">MASUK</span>';
  $('#sidebar').classList.remove('open');
  $('#overlay').classList.remove('show');
}

$('#logoutBtn').addEventListener('click', logout);

// ---------- NAVIGASI ----------
function renderNav(){
  const items = NAV[state.role] || [];
  $('#sbNav').innerHTML = items.map(it => `
    <button class="nav-item ${it.id===state.page?'active':''}" data-page="${it.id}">
      ${svgIcon(it.icon)}
      <span>${esc(it.label)}</span>
    </button>`).join('');
  $('#sbNav').querySelectorAll('.nav-item').forEach(b => {
    b.addEventListener('click', () => {
      renderPage(b.dataset.page);
      $('#sidebar').classList.remove('open');
      $('#overlay').classList.remove('show');
    });
  });
}

$('#hamburger').addEventListener('click', () => {
  $('#sidebar').classList.add('open');
  $('#overlay').classList.add('show');
});
$('#overlay').addEventListener('click', () => {
  $('#sidebar').classList.remove('open');
  $('#overlay').classList.remove('show');
});

// ---------- ROUTER ----------
function renderPage(pageId){
  const allowed = (NAV[state.role] || []).map(n => n.id);
  if(!allowed.includes(pageId)) pageId = 'dashboard';
  state.page = pageId;

  $('#sbNav').querySelectorAll('.nav-item').forEach(b => {
    b.classList.toggle('active', b.dataset.page === pageId);
  });

  const meta = (NAV[state.role] || []).find(n => n.id === pageId);
  $('#pageTitle').textContent = meta ? meta.label : 'Dashboard';

  const content = $('#content');
  switch(pageId){
    case 'dashboard': content.innerHTML = viewDashboard(); bindDashboard(); break;
    case 'absensi':   content.innerHTML = viewAbsensi();   bindAbsensi();   break;
    case 'siswa':     content.innerHTML = viewSiswa();     break;
    case 'guru':      content.innerHTML = viewGuru();      break;
    case 'kelas':     content.innerHTML = viewKelas();     break;
    case 'kalender':  content.innerHTML = viewKalender();  break;
    case 'laporan':   content.innerHTML = viewLaporan();   break;
    case 'notifikasi':content.innerHTML = viewNotifikasi();break;
    case 'log':       content.innerHTML = viewLog();       break;
    case 'pengaturan':content.innerHTML = viewPengaturan();break;
    case 'riwayat':   content.innerHTML = viewRiwayat();   break;
    default:          content.innerHTML = viewDashboard(); bindDashboard();
  }
  window.scrollTo({top:0, behavior:'smooth'});
}

// ---------- VIEWS ----------
function viewDashboard(){
  const u = state.user;
  const greeting = new Date().getHours() < 11 ? 'Good Morning' : new Date().getHours() < 15 ? 'Good Afternoon' : 'Good Evening';
  const isSiswa = state.role === 'siswa';
  const stats = isSiswa ? [
    {ic:'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-5 14H7v-2h7v2zm3-4H7v-2h10v2zm0-4H7V7h10v2z', cls:'blue', lbl:'Kehadiran', val:'94%', sub:'Semester ini'},
    {ic:'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z', cls:'green', lbl:'Prestasi', val:'A', sub:'Rata-rata'},
    {ic:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z', cls:'purple', lbl:'Izin', val:'2', sub:'Bulan ini'},
    {ic:'M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm1 15h-2v-2h2v2zm0-4h-2V7h2v6z', cls:'amber', lbl:'Alfa', val:'0', sub:'Tanpa keterangan'},
    {ic:'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z', cls:'pink', lbl:'Notifikasi', val:'3', sub:'Belum dibaca'}
  ] : [
    {ic:'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z', cls:'blue', lbl:'Total Siswa', val:String(DATA.siswa.length), sub:'Aktif terdaftar'},
    {ic:'M12 17.27L18.18 21l-1.64-7.03L22 9.24l-7.19-.61L12 2 9.19 8.63 2 9.24l5.46 4.73L5.82 21z', cls:'green', lbl:'Total Guru', val:String(DATA.guru.length), sub:'Pengajar aktif'},
    {ic:'M4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6zm16-4H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2z', cls:'purple', lbl:'Total Kelas', val:String(DATA.kelas.length), sub:'Rombongan belajar'},
    {ic:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z', cls:'amber', lbl:'Absensi Hari Ini', val:'86%', sub:'Hadir dari 121'},
    {ic:'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z', cls:'pink', lbl:'Notifikasi', val:'3', sub:'Terbaru'}
  ];
  const statsHtml = stats.map(s => `
    <div class="stat">
      <div class="ic ${s.cls}">${svgIcon(s.ic)}</div>
      <div>
        <div class="lbl">${esc(s.lbl)}</div>
        <div class="val">${esc(s.val)}</div>
        <div class="sub" style="color:var(--${s.cls})">${esc(s.sub)}</div>
      </div>
    </div>`).join('');

  const recentRows = DATA.siswa.slice(0,5).map(s => {
    const st = s.status === 'Aktif' ? 'Hadir' : s.status;
    const cls = st === 'Hadir' ? 'b-green' : st === 'Cuti' ? 'b-amber' : 'b-gray';
    return `<tr><td><b>${esc(s.nama)}</b></td><td>${esc(s.kelas)}</td><td>${esc(s.nis)}</td><td><span class="badge ${cls}">${esc(st)}</span></td><td>20 Mei 2024</td></tr>`;
  }).join('');

  const noticesHtml = DATA.notifikasi.map(n => `
    <div class="notice">
      <div class="ic">${svgIcon('M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z')}</div>
      <div><h5>${esc(n.judul)}</h5><p>${esc(n.isi)}</p><div class="dt">${esc(n.tgl)}</div></div>
    </div>`).join('');

  const qa = [
    {lbl:'Absensi', ic:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z', pg:'absensi', cls:'blue'},
    {lbl:'Data Siswa', ic:'M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z', pg:'siswa', cls:'green'},
    {lbl:'Laporan', ic:'M19 3H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM9 17H7v-7h2v7zm4 0h-2V7h2v10zm4 0h-2v-4h2v4z', pg:'laporan', cls:'purple'},
    {lbl:'Kalender', ic:'M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z', pg:'kalender', cls:'amber'},
    {lbl:'Notifikasi', ic:'M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z', pg:'notifikasi', cls:'pink'},
    {lbl:'Pengaturan', ic:'M19.14 12.94c.04-.3.06-.61.06-.94 0-.32-.02-.64-.07-.94l2.03-1.58c.18-.14.23-.41.12-.61l-1.92-3.32c-.12-.22-.37-.29-.59-.22l-2.39.96c-.5-.38-1.03-.7-1.62-.94l-.36-2.54c-.04-.24-.24-.41-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96c-.22-.08-.47 0-.59.22L2.74 8.87c-.12.21-.08.47.12.61l2.03 1.58c-.05.3-.09.63-.09.94s.02.64.07.94l-2.03 1.58c-.18.14-.23.41-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32c.12-.22.07-.47-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z', pg:'pengaturan', cls:'gray'}
  ];
  const allowedQa = qa.filter(q => (NAV[state.role]||[]).some(n => n.id === q.pg)).slice(0,6);
  const qaHtml = allowedQa.map(q => `
    <button class="qa" data-goto="${q.pg}">
      <span class="${q.cls}" style="width:38px;height:38px;border-radius:10px;display:grid;place-items:center">${svgIcon(q.ic)}</span>
      <span>${esc(q.lbl)}</span>
    </button>`).join('');

  return `
    <div class="hero">
      <div>
        <h2>${greeting}, 👋</h2>
        <h3>${esc(u.name)}!</h3>
        <p>Selamat datang di ABSENMURID — pantau kehadiran dengan mudah.</p>
      </div>
      <div class="art">📚</div>
    </div>

    <div class="stats">${statsHtml}</div>

    <div class="grid2">
      <div class="panel">
        <div class="panel-head"><h4>${isSiswa?'Ringkasan Kehadiran':'Aktivitas Absensi Terbaru'}</h4><button class="link" data-goto="${isSiswa?'riwayat':'laporan'}">Lihat Semua</button></div>
        <div style="overflow-x:auto">
          <table class="tbl">
            <thead><tr><th>Nama</th><th>Kelas</th><th>NIS</th><th>Status</th><th>Tanggal</th></tr></thead>
            <tbody>${recentRows}</tbody>
          </table>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><h4>Notice Board</h4><button class="link" data-goto="notifikasi">Lihat Semua</button></div>
        ${noticesHtml}
      </div>
    </div>

    <div class="grid3">
      <div class="panel">
        <div class="panel-head"><h4>Kalender Akademik</h4><button class="link" data-goto="kalender">Lihat Kalender</button></div>
        <div style="text-align:center;font-size:.8rem;font-weight:700;margin-bottom:6px">Mei 2024</div>
        <table class="cal">
          <thead><tr><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Sat</th><th>Sun</th></tr></thead>
          <tbody>${buildCalendarCells()}</tbody>
        </table>
      </div>

      <div class="panel">
        <div class="panel-head"><h4>Quick Access</h4></div>
        <div class="qa-grid">${qaHtml}</div>
      </div>

      <div class="panel">
        <div class="panel-head"><h4>Performance Overview</h4><button class="link" data-goto="laporan">View Details</button></div>
        <div class="donut-wrap">
          <div class="donut">
            <svg width="130" height="130" viewBox="0 0 130 130">
              <circle cx="65" cy="65" r="52" fill="none" stroke="#e2e8f0" stroke-width="16"/>
              <circle cx="65" cy="65" r="52" fill="none" stroke="#22c55e" stroke-width="16" stroke-dasharray="196 327" stroke-dashoffset="0"/>
              <circle cx="65" cy="65" r="52" fill="none" stroke="#3b82f6" stroke-width="16" stroke-dasharray="65 327" stroke-dashoffset="-196"/>
              <circle cx="65" cy="65" r="52" fill="none" stroke="#f59e0b" stroke-width="16" stroke-dasharray="39 327" stroke-dashoffset="-261"/>
              <circle cx="65" cy="65" r="52" fill="none" stroke="#ef4444" stroke-width="16" stroke-dasharray="26 327" stroke-dashoffset="-300"/>
            </svg>
            <div class="center"><b>86%</b><small>Overall<br>Performance</small></div>
          </div>
          <div class="legend">
            <div class="li"><i style="background:#22c55e"></i>Hadir <b>60%</b></div>
            <div class="li"><i style="background:#3b82f6"></i>Izin <b>20%</b></div>
            <div class="li"><i style="background:#f59e0b"></i>Sakit <b>12%</b></div>
            <div class="li"><i style="background:#ef4444"></i>Alfa <b>8%</b></div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function buildCalendarCells(){
  const {offset, hari, hariIni} = DATA.kalender;
  let cells = '';
  for(let i=0;i<offset;i++) cells += `<td class="mut">${29+i}</td>`;
  let day = 1;
  while(day <= hari){
    let row = '';
    for(let c=0;c<7;c++){
      if(day > hari){
        row += `<td class="mut">${day-hari}</td>`;
        day++;
        continue;
      }
      const col = (offset + day - 1) % 7;
      const isSun = col === 6;
      row += `<td class="${day===hariIni?'today':''} ${isSun&&day!==hariIni?'sun':''}">${day}</td>`;
      day++;
    }
    cells += `<tr>${row}</tr>`;
  }
  return cells;
}

function bindDashboard(){
  $('#content').querySelectorAll('[data-goto]').forEach(b => {
    b.addEventListener('click', () => renderPage(b.dataset.goto));
  });
}

// ---------- ABSENSI ----------
function viewAbsensi(){
  const rows = DATA.siswa.map((s,i) => {
    const key = `${s.kelas}|${s.nis}|${todayISO()}`;
    const cur = state.attendance[key] || '';
    return `<tr>
      <td>${i+1}</td>
      <td><b>${esc(s.nama)}</b></td>
      <td>${esc(s.nis)}</td>
      <td>${esc(s.kelas)}</td>
      <td>
        <div class="att-actions" data-key="${esc(key)}">
          <button class="att-btn ${cur==='H'?'on-h':''}" data-st="H" title="Hadir">H</button>
          <button class="att-btn ${cur==='S'?'on-s':''}" data-st="S" title="Sakit">S</button>
          <button class="att-btn ${cur==='I'?'on-s':''}" data-st="I" title="Izin">I</button>
          <button class="att-btn ${cur==='A'?'on-a':''}" data-st="A" title="Alfa">A</button>
        </div>
      </td>
    </tr>`;
  }).join('');
  return `
    <div class="page-card">
      <h3>Input Absensi Hari Ini</h3>
      <p class="desc">Tanggal: ${fmtTanggal(todayISO())} • Klik tombol H/S/I/A untuk menandai kehadiran siswa.</p>
      <div class="toolbar">
        <button class="btn-sm btn-blue" id="btnSimpanAbsensi">${svgIcon('M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z')} Simpan Absensi</button>
        <button class="btn-sm btn-ghost" id="btnResetAbsensi">Reset</button>
      </div>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>#</th><th>Nama Siswa</th><th>NIS</th><th>Kelas</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

function bindAbsensi(){
  $('#content').querySelectorAll('.att-actions').forEach(group => {
    group.querySelectorAll('.att-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const key = group.dataset.key;
        const st = btn.dataset.st;
        state.attendance[key] = st;
        group.querySelectorAll('.att-btn').forEach(b => b.classList.remove('on-h','on-s','on-a'));
        btn.classList.add(st==='H'?'on-h':st==='A'?'on-a':'on-s');
      });
    });
  });
  const simpan = $('#btnSimpanAbsensi');
  if(simpan){
    simpan.addEventListener('click', async () => {
      const total = Object.keys(state.attendance).length;
      if(!total){ alert('Belum ada siswa yang ditandai.'); return; }
      // Contoh simpan ke Firestore:
      // await setDoc(doc(db,'attendance', todayISO() + '_' + state.user.uid), {
      //   recordedBy: state.user.uid,
      //   recordedAt: serverTimestamp(),
      //   entries: state.attendance
      // });
      alert(`Absensi tersimpan. ${total} entri tercatat di sesi ini.`);
    });
  }
  const reset = $('#btnResetAbsensi');
  if(reset) reset.addEventListener('click', () => { state.attendance = {}; renderPage('absensi'); });
}

// ---------- DATA SISWA ----------
function viewSiswa(){
  const rows = DATA.siswa.map((s,i) => `<tr><td>${i+1}</td><td><b>${esc(s.nama)}</b></td><td>${esc(s.nis)}</td><td>${esc(s.kelas)}</td><td>${esc(s.jk)}</td><td><span class="badge ${s.status==='Aktif'?'b-green':'b-amber'}">${esc(s.status)}</span></td></tr>`).join('');
  return `
    <div class="page-card">
      <h3>Data Siswa</h3>
      <p class="desc">Daftar seluruh siswa terdaftar.</p>
      <div class="toolbar"><button class="btn-sm btn-blue">${svgIcon('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z')} Tambah Siswa</button></div>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>#</th><th>Nama</th><th>NIS</th><th>Kelas</th><th>JK</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

// ---------- DATA GURU ----------
function viewGuru(){
  const rows = DATA.guru.map((g,i) => `<tr><td>${i+1}</td><td><b>${esc(g.nama)}</b></td><td>${esc(g.nip)}</td><td>${esc(g.mapel)}</td><td>${esc(g.kelas)}</td><td><span class="badge b-green">${esc(g.status)}</span></td></tr>`).join('');
  return `
    <div class="page-card">
      <h3>Data Guru</h3>
      <p class="desc">Daftar guru dan mata pelajaran yang diampu.</p>
      <div class="toolbar"><button class="btn-sm btn-blue">${svgIcon('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z')} Tambah Guru</button></div>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>#</th><th>Nama</th><th>NIP</th><th>Mapel</th><th>Kelas</th><th>Status</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

// ---------- KELAS ----------
function viewKelas(){
  const rows = DATA.kelas.map((k,i) => `<tr><td>${i+1}</td><td><b>${esc(k.id)}</b></td><td>${esc(k.wali)}</td><td>${k.jumlah}</td><td>${esc(k.ruang)}</td></tr>`).join('');
  return `
    <div class="page-card">
      <h3>Manajemen Kelas</h3>
      <p class="desc">Rombongan belajar dan wali kelas.</p>
      <div class="toolbar"><button class="btn-sm btn-blue">${svgIcon('M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z')} Tambah Kelas</button></div>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>#</th><th>Kelas</th><th>Wali Kelas</th><th>Jumlah</th><th>Ruang</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

// ---------- KALENDER ----------
function viewKalender(){
  return `
    <div class="page-card">
      <h3>Kalender Akademik</h3>
      <p class="desc">Agenda dan jadwal penting sekolah.</p>
      <div style="text-align:center;font-weight:800;font-size:1rem;margin:8px 0 12px">Mei 2024</div>
      <table class="cal">
        <thead><tr><th>Mon</th><th>Tue</th><th>Wed</th><th>Thu</th><th>Fri</th><th>Sat</th><th>Sun</th></tr></thead>
        <tbody>${buildCalendarCells()}</tbody>
      </table>
      <div style="margin-top:18px">
        ${DATA.notifikasi.map(n => `<div class="notice"><div class="ic">${svgIcon('M19 3h-1V1h-2v2H8V1H6v2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 16H5V8h14v11z')}</div><div><h5>${esc(n.judul)}</h5><p>${esc(n.isi)}</p><div class="dt">${esc(n.tgl)}</div></div></div>`).join('')}
      </div>
    </div>`;
}

// ---------- LAPORAN ----------
function viewLaporan(){
  const rows = DATA.siswa.map(s => {
    const h = Math.floor(Math.random()*10)+80;
    const i = Math.floor(Math.random()*8);
    const a = Math.max(100 - h - i, 0);
    return `<tr><td><b>${esc(s.nama)}</b></td><td>${esc(s.kelas)}</td><td><span class="badge b-green">${h}%</span></td><td><span class="badge b-blue">${i}%</span></td><td><span class="badge b-red">${a}%</span></td></tr>`;
  }).join('');
  return `
    <div class="page-card">
      <h3>Laporan Absensi</h3>
      <p class="desc">Rekap persentase kehadiran per siswa.</p>
      <div class="toolbar"><button class="btn-sm btn-blue">${svgIcon('M19 9l-1.41 1.41L16.17 9H13V4h-2v5H7.83l1.42-1.41L7.83 6.17 5.41 8.59 12 15.17l6.59-6.58z')} Export CSV</button></div>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>Nama</th><th>Kelas</th><th>Hadir</th><th>Izin/Sakit</th><th>Alfa</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

// ---------- NOTIFIKASI ----------
function viewNotifikasi(){
  const items = DATA.notifikasi.map(n => `
    <div class="notice">
      <div class="ic">${svgIcon('M12 22c1.1 0 2-.9 2-2h-4c0 1.1.9 2 2 2zm6-6v-5c0-3.07-1.63-5.64-4.5-6.32V4c0-.83-.67-1.5-1.5-1.5s-1.5.67-1.5 1.5v.68C7.64 5.36 6 7.92 6 11v5l-2 2v1h16v-1l-2-2z')}</div>
      <div><h5>${esc(n.judul)}</h5><p>${esc(n.isi)}</p><div class="dt">${esc(n.tgl)}</div></div>
    </div>`).join('');
  return `
    <div class="page-card">
      <h3>Notifikasi</h3>
      <p class="desc">Pengumuman dan pemberitahuan terbaru.</p>
      ${items}
    </div>`;
}

// ---------- LOG ----------
function viewLog(){
  const rows = DATA.log.map(l => `<tr><td>${esc(l.waktu)}</td><td><span class="badge b-purple">${esc(l.user)}</span></td><td>${esc(l.aksi)}</td><td>${esc(l.ip)}</td></tr>`).join('');
  return `
    <div class="page-card">
      <h3>Log Aktivitas</h3>
      <p class="desc">Rekam jejak aktivitas pengguna sistem.</p>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>Waktu</th><th>User</th><th>Aksi</th><th>IP</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

// ---------- PENGATURAN ----------
function viewPengaturan(){
  return `
    <div class="page-card">
      <h3>Pengaturan</h3>
      <p class="desc">Konfigurasi dasar aplikasi.</p>
      <div class="field"><label>Nama Sekolah</label>
        <div class="input-box"><input type="text" id="setSchool" value="${esc(DATA.school)}"></div>
      </div>
      <div class="field"><label>Nama Aplikasi</label>
        <div class="input-box"><input type="text" id="setApp" value="ABSENMURID"></div>
      </div>
      <button class="btn-sm btn-blue" id="btnSaveSetting">${svgIcon('M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z')} Simpan Pengaturan</button>
    </div>`;
}

// ---------- RIWAYAT (SISWA) ----------
function viewRiwayat(){
  const rows = [
    ['20 Mei 2024','Hadir','b-green'],
    ['19 Mei 2024','Hadir','b-green'],
    ['18 Mei 2024','Izin','b-blue'],
    ['17 Mei 2024','Hadir','b-green'],
    ['16 Mei 2024','Sakit','b-amber']
  ].map(r => `<tr><td>${r[0]}</td><td><span class="badge ${r[2]}">${r[1]}</span></td><td>—</td></tr>`).join('');
  return `
    <div class="page-card">
      <h3>Riwayat Absensi</h3>
      <p class="desc">Catatan kehadiran pribadi.</p>
      <div style="overflow-x:auto">
        <table class="tbl">
          <thead><tr><th>Tanggal</th><th>Status</th><th>Keterangan</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    </div>`;
}

// Delegasi global untuk tombol pengaturan
document.addEventListener('click', (e) => {
  const el = e.target.closest('#btnSaveSetting');
  if(el){
    const sc = $('#setSchool');
    if(sc){ DATA.school = sc.value.trim() || DATA.school; $('#brandSchool').textContent = DATA.school; $('#sbSchool').textContent = DATA.school; alert('Pengaturan tersimpan.'); }
  }
});

// ---------- BOOT: cek sesi Firebase ----------
onAuthStateChanged(auth, async (fbUser) => {
  if(!fbUser) return;
  try{
    const snap = await getDoc(doc(db, 'users', fbUser.uid));
    if(!snap.exists()) return;
    const p = snap.data();
    enterApp({
      uid: fbUser.uid,
      email: p.email || fbUser.email,
      role: (p.role || '').toLowerCase(),
      name: p.name || fbUser.email,
      kelas: p.kelas || '—',
      extra: p.nis || p.nip || '—'
    });
  }catch(err){
    console.error('Restore session gagal:', err);
  }
});