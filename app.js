const API_URL = 'https://script.google.com/macros/s/AKfycbyAH-8NyOEHASf28TvQPY8x20YD46U6m0TRMd7iRzfU6OtX7M0hbSX9N9eBS1_znhe7/exec';

const swalTheme = {
  confirmButtonColor: '#166534',
  cancelButtonColor: '#64748b',
  reverseButtons: true,
  customClass: {
    popup: 'rounded-2xl',
    confirmButton: 'rounded-lg px-5 py-2.5 text-sm font-bold',
    cancelButton: 'rounded-lg px-5 py-2.5 text-sm font-bold'
  }
};

function showSuccess(message) {
  return Swal.fire({
    ...swalTheme,
    icon: 'success',
    title: 'Berhasil',
    text: message,
    timer: 2200,
    timerProgressBar: true
  });
}

function showError(message) {
  return Swal.fire({
    ...swalTheme,
    icon: 'error',
    title: 'Terjadi kesalahan',
    text: message
  });
}

let state = {
  guru: null,
  semuaSiswa: [],
  siswaKelasAktif: []
};

let raportRequestSequence = 0;

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW gagal:', err));
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('absen-tanggal').valueAsDate = new Date();

  const savedSession = localStorage.getItem('APP_SESSION');
  if (savedSession) {
    try {
      const parsed = JSON.parse(savedSession);
      state.guru = parsed.guru;
      state.semuaSiswa = parsed.siswa;
      initDashboard();
    } catch (err) {
      localStorage.removeItem('APP_SESSION');
    }
  }
});

async function postApi(action, data = {}) {
  const response = await fetch(API_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: action, ...data })
  });
  return await response.json();
}

document.getElementById('form-login').addEventListener('submit', async (e) => {
  e.preventDefault();
  const pin = document.getElementById('input-pin').value.trim();
  const btn = document.getElementById('btn-login');
  const msg = document.getElementById('login-msg');

  btn.disabled = true;
  btn.textContent = 'Memeriksa PIN...';
  msg.classList.add('hidden');

  try {
    const res = await postApi('login', { pin });
    if (res.status === 'success') {
      state.guru = res.guru;
      state.semuaSiswa = res.siswa;
      localStorage.setItem('APP_SESSION', JSON.stringify(res));
      initDashboard();
      await Swal.fire({
        ...swalTheme,
        icon: 'success',
        title: 'Login berhasil',
        text: `Selamat datang, ${res.guru.Nama_Guru}`,
        timer: 1800,
        timerProgressBar: true
      });
    } else {
      msg.textContent = res.message;
      msg.classList.remove('hidden');
      await showError(res.message);
    }
  } catch (err) {
    msg.textContent = 'Gagal terhubung ke server. Periksa koneksi internet.';
    msg.classList.remove('hidden');
    await showError('Gagal terhubung ke server. Periksa koneksi internet.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk Aplikasi';
  }
});

async function logout() {
  const result = await Swal.fire({
    ...swalTheme,
    icon: 'question',
    title: 'Keluar aplikasi?',
    text: 'Sesi login Anda akan diakhiri.',
    showCancelButton: true,
    confirmButtonText: 'Ya, keluar',
    cancelButtonText: 'Batal'
  });

  if (!result.isConfirmed) return;

  localStorage.removeItem('APP_SESSION');
  localStorage.removeItem('ACTIVE_TAB');
  localStorage.removeItem('ACTIVE_KELAS');
  localStorage.removeItem('ACTIVE_SEMESTER');
  location.reload();
}

function initDashboard() {
  document.getElementById('view-login').classList.add('hidden');
  document.getElementById('view-app').classList.remove('hidden');

  document.getElementById('header-guru').textContent = state.guru.Nama_Guru;
  document.getElementById('header-mapel').textContent = `Mapel: ${state.guru.Mapel}`;

  const selectKelas = document.getElementById('select-kelas');
  const daftarKelas = String(state.guru.Kelas_Diampu).split(',').map(k => k.trim());
  selectKelas.innerHTML = daftarKelas.map(k => `<option value="${k}">${k}</option>`).join('');

  const savedKelas = localStorage.getItem('ACTIVE_KELAS');
  if (savedKelas && daftarKelas.includes(savedKelas)) {
    selectKelas.value = savedKelas;
  }

  const savedSemester = localStorage.getItem('ACTIVE_SEMESTER');
  const semesterSelect = document.getElementById('nilai-semester');
  if (savedSemester) semesterSelect.value = savedSemester;

  onKelasChange();
  switchTab(localStorage.getItem('ACTIVE_TAB') || 'absensi');
}

function onKelasChange() {
  const kelas = document.getElementById('select-kelas').value;
  localStorage.setItem('ACTIVE_KELAS', kelas);
  state.siswaKelasAktif = state.semuaSiswa.filter(s => String(s.Kelas).trim() === kelas);

  renderFormAbsensi();
  renderFormNilai();

  const selectRaport = document.getElementById('raport-siswa');
  selectRaport.innerHTML = state.siswaKelasAktif
    .map(s => `<option value="${s.NIS}">${s.Nama_Siswa} (${s.NIS})</option>`)
    .join('');
  document.getElementById('print-area').classList.add('hidden');
  muatNilaiTersimpan();
  if (document.getElementById('tab-raport') && !document.getElementById('tab-raport').classList.contains('hidden')) {
    muatRaport();
  }
}

function onSemesterChange() {
  localStorage.setItem('ACTIVE_SEMESTER', document.getElementById('nilai-semester').value);
  muatNilaiTersimpan();
  if (!document.getElementById('tab-raport').classList.contains('hidden')) {
    muatRaport();
  }
}

function tampilkanLoadingNilai(jumlah = 3) {
  const container = document.getElementById('list-siswa-nilai');
  container.innerHTML = Array.from({ length: jumlah }, (_, i) => `
    <div class="student-row loading-card px-4 py-4" aria-label="Memuat data nilai">
      <div class="mb-3 flex items-center justify-between">
        <div class="flex min-w-0 flex-1 items-center gap-3">
          <div class="skeleton h-9 w-9 shrink-0 rounded-full"></div>
          <div class="min-w-0 flex-1 space-y-2">
            <div class="skeleton h-3 w-32 max-w-[65%]"></div>
            <div class="skeleton h-2 w-20"></div>
          </div>
        </div>
        <div class="skeleton h-7 w-16 shrink-0"></div>
      </div>
      <div class="grid grid-cols-3 gap-2.5">
        <div class="skeleton h-10"></div>
        <div class="skeleton h-10"></div>
        <div class="skeleton h-10"></div>
      </div>
    </div>
  `).join('');
}

async function muatNilaiTersimpan() {
  const kelas = document.getElementById('select-kelas').value;
  const mapel = state.guru.Mapel;
  const semester = document.getElementById('nilai-semester').value;
  const btn = document.getElementById('btn-simpan-nilai');

  tampilkanLoadingNilai(Math.min(state.siswaKelasAktif.length || 3, 4));
  btn.disabled = true;
  btn.textContent = 'Memuat data nilai...';

  const url = `${API_URL}?action=get_nilai&kelas=${encodeURIComponent(kelas)}&mapel=${encodeURIComponent(mapel)}&semester=${encodeURIComponent(semester)}`;

  try {
    const response = await fetch(url);
    const res = await response.json();
    renderFormNilai();

    state.siswaKelasAktif.forEach(s => {
      document.getElementById(`tugas_${s.NIS}`).value = 0;
      document.getElementById(`uts_${s.NIS}`).value = 0;
      document.getElementById(`uas_${s.NIS}`).value = 0;
      document.getElementById(`akhir_${s.NIS}`).textContent = 0;
    });

    if (res.status === 'success' && res.data.length > 0) {
      res.data.forEach(item => {
        const inputTugas = document.getElementById(`tugas_${item.NIS}`);
        if (inputTugas) {
          inputTugas.value = item.Tugas || 0;
          document.getElementById(`uts_${item.NIS}`).value = item.UTS || 0;
          document.getElementById(`uas_${item.NIS}`).value = item.UAS || 0;
          document.getElementById(`akhir_${item.NIS}`).textContent = item.Nilai_Akhir || 0;
        }
      });
    }
  } catch (err) {
    renderFormNilai();
    console.warn('Gagal memuat nilai lama:', err);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Semua Nilai';
  }
}


function switchTab(tabName) {
  localStorage.setItem('ACTIVE_TAB', tabName);
  ['absensi', 'nilai', 'raport'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.add('hidden');
    const nav = document.getElementById(`nav-${t}`);
    nav.classList.remove('active');
  });

  document.getElementById(`tab-${tabName}`).classList.remove('hidden');
  const activeNav = document.getElementById(`nav-${tabName}`);
  activeNav.classList.add('active');

  if (tabName === 'raport') {
    muatRaport();
  }
}

function renderFormAbsensi() {
  const container = document.getElementById('list-siswa-absen');
  if (state.siswaKelasAktif.length === 0) {
    container.innerHTML = '<div class="px-4 py-10 text-center"><span class="material-symbols-outlined text-3xl text-slate-300">group_off</span><p class="mt-2 text-sm text-slate-500">Tidak ada data siswa di kelas ini.</p></div>';
    return;
  }

  container.innerHTML = state.siswaKelasAktif.map((s, i) => `
    <div class="student-row attendance-row flex items-center justify-between gap-3 px-4 py-3.5">
      <div class="flex flex-1 min-w-0 items-center gap-3">
        <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">${i + 1}</div>
        <div class="min-w-0 flex-1">
          <p class="truncate text-sm font-bold text-slate-800">${s.Nama_Siswa}</p>
          <p class="mt-0.5 text-[11px] font-medium text-slate-400">NIS ${s.NIS}</p>
        </div>
      </div>
      <div class="attendance-options flex shrink-0 gap-1.5" data-nis="${s.NIS}">
        ${['H', 'S', 'I', 'A'].map(st => `
          <label class="cursor-pointer">
            <input type="radio" name="absen_${s.NIS}" value="${st}" ${st === 'H' ? 'checked' : ''} class="attendance-input hidden">
            <span class="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-300 text-xs font-bold text-slate-500 transition">
              ${st}
            </span>
          </label>
        `).join('')}
      </div>
    </div>
  `).join('');
}

async function kirimAbsensi() {
  const btn = document.getElementById('btn-simpan-absen');
  const records = state.siswaKelasAktif.map(s => {
    const selected = document.querySelector(`input[name="absen_${s.NIS}"]:checked`);
    return { nis: s.NIS, status: selected ? selected.value : 'H' };
  });

  const payload = {
    tanggal: document.getElementById('absen-tanggal').value,
    kelas: document.getElementById('select-kelas').value,
    mapel: state.guru.Mapel,
    guru: state.guru.Nama_Guru,
    records: records
  };

  btn.disabled = true;
  btn.textContent = 'Menyimpan ke Server...';

  try {
    const res = await postApi('simpan_absensi', { payload });
    await showSuccess(res.message);
  } catch (err) {
    await showError('Gagal menyimpan absensi.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Absensi Kelas';
  }
}

function renderFormNilai() {
  const container = document.getElementById('list-siswa-nilai');
  if (state.siswaKelasAktif.length === 0) {
    container.innerHTML = '<div class="px-4 py-10 text-center"><span class="material-symbols-outlined text-3xl text-slate-300">group_off</span><p class="mt-2 text-sm text-slate-500">Tidak ada data siswa di kelas ini.</p></div>';
    return;
  }
  container.innerHTML = state.siswaKelasAktif.map((s, i) => `
    <div class="student-row px-4 py-4">
      <div class="mb-3 flex items-center justify-between">
        <div class="flex flex-1 min-w-0 items-center gap-3">
          <div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold text-slate-500">${i + 1}</div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-sm font-bold text-slate-800">${s.Nama_Siswa}</p>
            <p class="mt-0.5 text-[11px] font-medium text-slate-400">NIS ${s.NIS}</p>
          </div>
        </div>
        <span class="shrink-0 rounded-lg bg-green-50 px-2.5 py-1 text-xs font-bold text-green-700">
          Akhir: <span id="akhir_${s.NIS}">0</span>
        </span>
      </div>
      <div class="grid grid-cols-3 gap-2.5">
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-400">Tugas 30%</label>
          <input type="number" id="tugas_${s.NIS}" min="0" max="100" value="0" oninput="hitungNilaiAkhir('${s.NIS}')"
            class="field w-full px-2 py-2 text-sm text-center font-bold">
        </div>
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-400">UTS 30%</label>
          <input type="number" id="uts_${s.NIS}" min="0" max="100" value="0" oninput="hitungNilaiAkhir('${s.NIS}')"
            class="field w-full px-2 py-2 text-sm text-center font-bold">
        </div>
        <div>
          <label class="mb-1.5 block text-[10px] font-bold uppercase tracking-wide text-slate-400">UAS 40%</label>
          <input type="number" id="uas_${s.NIS}" min="0" max="100" value="0" oninput="hitungNilaiAkhir('${s.NIS}')"
            class="field w-full px-2 py-2 text-sm text-center font-bold">
        </div>
      </div>
    </div>
  `).join('');
}

function hitungNilaiAkhir(nis) {
  const t = Number(document.getElementById(`tugas_${nis}`).value) || 0;
  const uts = Number(document.getElementById(`uts_${nis}`).value) || 0;
  const uas = Number(document.getElementById(`uas_${nis}`).value) || 0;
  const akhir = Math.round((t * 0.3) + (uts * 0.3) + (uas * 0.4));
  document.getElementById(`akhir_${nis}`).textContent = akhir;
}

async function kirimNilai() {
  const btn = document.getElementById('btn-simpan-nilai');
  const records = state.siswaKelasAktif.map(s => ({
    nis: s.NIS,
    tugas: document.getElementById(`tugas_${s.NIS}`).value,
    uts: document.getElementById(`uts_${s.NIS}`).value,
    uas: document.getElementById(`uas_${s.NIS}`).value,
    akhir: document.getElementById(`akhir_${s.NIS}`).textContent
  }));

  const payload = {
    semester: document.getElementById('nilai-semester').value,
    kelas: document.getElementById('select-kelas').value,
    mapel: state.guru.Mapel,
    records: records
  };

  btn.disabled = true;
  btn.textContent = 'Menyimpan Nilai...';

  try {
    const res = await postApi('simpan_nilai', { payload });
    await showSuccess(res.message);
  } catch (err) {
    await showError('Gagal menyimpan nilai.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Semua Nilai';
  }
}

async function muatRaport() {
  const requestSequence = ++raportRequestSequence;
  const nis = document.getElementById('raport-siswa').value;
  const kelas = document.getElementById('select-kelas').value;
  const semester = document.getElementById('nilai-semester').value;
  const siswaObj = state.siswaKelasAktif.find(s => String(s.NIS) === String(nis));
  const printArea = document.getElementById('print-area');
  const loading = document.getElementById('raport-loading');

  if (!nis || !siswaObj) {
    printArea.classList.add('hidden');
    return;
  }

  printArea.classList.remove('hidden');
  loading.classList.remove('hidden');
  loading.classList.add('flex');

  const url = `${API_URL}?action=raport&nis=${encodeURIComponent(nis)}&kelas=${encodeURIComponent(kelas)}&semester=${encodeURIComponent(semester)}`;

  try {
    const response = await fetch(url);
    const res = await response.json();
    if (requestSequence !== raportRequestSequence) return;

    if (res.status === 'success') {
      document.getElementById('print-area').classList.remove('hidden');
      document.getElementById('raport-subjudul').textContent = `Semester ${semester}`;
      document.getElementById('r-nama').textContent = siswaObj.Nama_Siswa;
      document.getElementById('r-nis').textContent = siswaObj.NIS;
      document.getElementById('r-kelas').textContent = kelas;

      const tbody = document.getElementById('r-tabel-nilai');
      if (res.nilai.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="border p-3 text-center text-slate-400">Belum ada nilai masuk.</td></tr>';
      } else {
        tbody.innerHTML = res.nilai.map(n => `
          <tr>
            <td class="border border-slate-300 p-2 font-semibold">${n.Mapel}</td>
            <td class="border border-slate-300 p-2 text-center">${n.Tugas}</td>
            <td class="border border-slate-300 p-2 text-center">${n.UTS}</td>
            <td class="border border-slate-300 p-2 text-center">${n.UAS}</td>
            <td class="border border-slate-300 p-2 text-center font-bold">${n.Nilai_Akhir}</td>
          </tr>
        `).join('');
      }

      document.getElementById('r-sakit').textContent = res.absensi.S || 0;
      document.getElementById('r-izin').textContent = res.absensi.I || 0;
      document.getElementById('r-alpa').textContent = res.absensi.A || 0;
    }
  } catch (err) {
    if (requestSequence !== raportRequestSequence) return;
    await showError('Gagal memuat data raport. Periksa koneksi internet.');
  } finally {
    if (requestSequence === raportRequestSequence) {
      loading.classList.add('hidden');
      loading.classList.remove('flex');
    }
  }
}