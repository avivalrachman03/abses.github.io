const API_URL = 'https://script.google.com/macros/s/AKfycbyAH-8NyOEHASf28TvQPY8x20YD46U6m0TRMd7iRzfU6OtX7M0hbSX9N9eBS1_znhe7/exec';

let state = {
  guru: null,
  semuaSiswa: [],
  siswaKelasAktif: []
};

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(err => console.warn('SW gagal:', err));
}

document.addEventListener('DOMContentLoaded', () => {
  document.getElementById('absen-tanggal').valueAsDate = new Date();

  const savedSession = localStorage.getItem('APP_SESSION');
  if (savedSession) {
    const parsed = JSON.parse(savedSession);
    state.guru = parsed.guru;
    state.semuaSiswa = parsed.siswa;
    initDashboard();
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
    } else {
      msg.textContent = res.message;
      msg.classList.remove('hidden');
    }
  } catch (err) {
    msg.textContent = 'Gagal terhubung ke server. Periksa koneksi internet.';
    msg.classList.remove('hidden');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Masuk Aplikasi';
  }
});

function logout() {
  localStorage.removeItem('APP_SESSION');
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

  onKelasChange();
}

function onKelasChange() {
  const kelas = document.getElementById('select-kelas').value;
  state.siswaKelasAktif = state.semuaSiswa.filter(s => String(s.Kelas).trim() === kelas);

  renderFormAbsensi();
  renderFormNilai();

  const selectRaport = document.getElementById('raport-siswa');
  selectRaport.innerHTML = state.siswaKelasAktif
    .map(s => `<option value="${s.NIS}">${s.Nama_Siswa} (${s.NIS})</option>`)
    .join('');
  document.getElementById('print-area').classList.add('hidden');
}

async function muatNilaiTersimpan() {
  const kelas = document.getElementById('select-kelas').value;
  const mapel = state.guru.Mapel;
  const semester = document.getElementById('nilai-semester').value;

  // Reset form ke 0 terlebih dahulu sebelum memuat data dari server
  state.siswaKelasAktif.forEach(s => {
    document.getElementById(`tugas_${s.NIS}`).value = 0;
    document.getElementById(`uts_${s.NIS}`).value = 0;
    document.getElementById(`uas_${s.NIS}`).value = 0;
    document.getElementById(`akhir_${s.NIS}`).textContent = 0;
  });

  const url = `${API_URL}?action=get_nilai&kelas=${encodeURIComponent(kelas)}&mapel=${encodeURIComponent(mapel)}&semester=${encodeURIComponent(semester)}`;

  try {
    const response = await fetch(url);
    const res = await response.json();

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
    console.warn('Gagal memuat nilai lama:', err);
  }
}


function switchTab(tabName) {
  ['absensi', 'nilai', 'raport'].forEach(t => {
    document.getElementById(`tab-${t}`).classList.add('hidden');
    const nav = document.getElementById(`nav-${t}`);
    nav.classList.remove('text-teal-700', 'font-bold');
    nav.classList.add('text-slate-400');
  });

  document.getElementById(`tab-${tabName}`).classList.remove('hidden');
  const activeNav = document.getElementById(`nav-${tabName}`);
  activeNav.classList.remove('text-slate-400');
  activeNav.classList.add('text-teal-700', 'font-bold');
}

function renderFormAbsensi() {
  const container = document.getElementById('list-siswa-absen');
  if (state.siswaKelasAktif.length === 0) {
    container.innerHTML = '<p class="text-center text-xs text-slate-400 py-6">Tidak ada data siswa di kelas ini.</p>';
    return;
  }

  container.innerHTML = state.siswaKelasAktif.map((s, i) => `
    <div class="bg-white p-3 rounded-xl shadow-sm flex justify-between items-center">
      <div>
        <p class="text-sm font-bold text-slate-800">${i + 1}. ${s.Nama_Siswa}</p>
        <p class="text-[11px] text-slate-400">NIS: ${s.NIS}</p>
      </div>
      <div class="flex gap-1.5" data-nis="${s.NIS}">
        ${['H', 'S', 'I', 'A'].map(st => `
          <label class="cursor-pointer">
            <input type="radio" name="absen_${s.NIS}" value="${st}" ${st === 'H' ? 'checked' : ''} class="peer hidden">
            <span class="w-8 h-8 rounded-lg border border-slate-300 flex items-center justify-center text-xs font-bold
              peer-checked:bg-teal-700 peer-checked:text-white peer-checked:border-teal-700">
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
    alert(res.message);
  } catch (err) {
    alert('Gagal menyimpan absensi.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Absensi Kelas';
  }
}

function renderFormNilai() {
  const container = document.getElementById('list-siswa-nilai');
  container.innerHTML = state.siswaKelasAktif.map((s, i) => `
    <div class="bg-white p-3.5 rounded-xl shadow-sm space-y-2">
      <div class="flex justify-between items-center">
        <p class="text-sm font-bold text-slate-800">${i + 1}. ${s.Nama_Siswa}</p>
        <span class="text-xs font-bold text-teal-700 bg-teal-50 px-2 py-0.5 rounded">
          Akhir: <span id="akhir_${s.NIS}">0</span>
        </span>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <div>
          <label class="text-[10px] text-slate-500 block">Tugas (30%)</label>
          <input type="number" id="tugas_${s.NIS}" min="0" max="100" value="0" oninput="hitungNilaiAkhir('${s.NIS}')"
            class="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-center font-semibold">
        </div>
        <div>
          <label class="text-[10px] text-slate-500 block">UTS (30%)</label>
          <input type="number" id="uts_${s.NIS}" min="0" max="100" value="0" oninput="hitungNilaiAkhir('${s.NIS}')"
            class="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-center font-semibold">
        </div>
        <div>
          <label class="text-[10px] text-slate-500 block">UAS (40%)</label>
          <input type="number" id="uas_${s.NIS}" min="0" max="100" value="0" oninput="hitungNilaiAkhir('${s.NIS}')"
            class="w-full border border-slate-300 rounded-lg px-2 py-1.5 text-sm text-center font-semibold">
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
    alert(res.message);
  } catch (err) {
    alert('Gagal menyimpan nilai.');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Simpan Semua Nilai';
  }
}

async function muatRaport() {
  const nis = document.getElementById('raport-siswa').value;
  const kelas = document.getElementById('select-kelas').value;
  const semester = document.getElementById('nilai-semester').value;
  const siswaObj = state.siswaKelasAktif.find(s => String(s.NIS) === String(nis));

  const url = `${API_URL}?action=raport&nis=${encodeURIComponent(nis)}&kelas=${encodeURIComponent(kelas)}&semester=${encodeURIComponent(semester)}`;

  try {
    const response = await fetch(url);
    const res = await response.json();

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
    alert('Gagal memuat data raport. Periksa koneksi internet.');
  }
}