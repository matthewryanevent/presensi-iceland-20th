import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  setDoc,
  updateDoc,
  writeBatch,
  deleteDoc,
} from 'firebase/firestore';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Lock,
  Minus,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Store,
  Trash2,
  Unlock,
  UserPlus,
  Users,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from 'lucide-react';
import { db } from './firebase';
import { INITIAL_PARTICIPANTS } from './data/initialData';

// Ganti kode PIN panitia di baris ini sesuai keinginan Anda
const EDITOR_PIN = '2010';
const EDITOR_STORAGE_KEY = 'phinisi_iceland_editor_mode';

const COLLECTION_NAME = 'participants_iceland_20th';
const WILS = ['DKI', 'BTN', 'BDB'];

const STATUS_OPTIONS = [
  { value: 'belum_konfirmasi', label: 'Belum Konfirmasi', badge: 'bg-slate-100 text-slate-700' },
  { value: 'konfirmasi_hadir', label: 'Konfirmasi H-1', badge: 'bg-amber-100 text-amber-800' },
  { value: 'berhalangan', label: 'Berhalangan', badge: 'bg-rose-100 text-rose-700' },
  { value: 'checked_in', label: 'Sudah Check-in', badge: 'bg-emerald-100 text-emerald-800' },
];

function pct(num, den) {
  if (!den) return '0.0';
  return ((num / den) * 100).toFixed(1);
}

function formatTime(iso) {
  if (!iso) return '-';
  try {
    return new Date(iso).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

export default function App() {
  const [participants, setParticipants] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncError, setSyncError] = useState('');
  const [seeding, setSeeding] = useState(false);

  // Mode Editor vs Viewer
  const [isEditor, setIsEditor] = useState(() => {
    try {
      return localStorage.getItem(EDITOR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showPinModal, setShowPinModal] = useState(false);
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState('');

  const [activeTab, setActiveTab] = useState('toko');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [wilFilter, setWilFilter] = useState('ALL');

  const [showAddModal, setShowAddModal] = useState(false);
  const [newForm, setNewForm] = useState({
    type: 'toko',
    nama: '',
    wil: 'DKI',
    wilayah: '',
    strata: '',
    lapisan: '',
    jabatan: '',
    customCategory: 'VIP / Tamu',
    actualPax: 1,
    notes: '',
  });

  // State untuk Modal Edit Data (2-langkah)
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState({
    nama: '',
    wil: 'DKI',
    wilayah: '',
    strata: '',
    lapisan: '',
    jabatan: '',
    customCategory: '',
    invitedPax: 0,
  });

  // Real-time Firestore subscription + auto-seed if empty
  useEffect(() => {
    const colRef = collection(db, COLLECTION_NAME);
    const unsub = onSnapshot(
      colRef,
      async (snapshot) => {
        setSyncError('');
        if (snapshot.empty && !seeding) {
          setSeeding(true);
          try {
            const batch = writeBatch(db);
            INITIAL_PARTICIPANTS.forEach((item) => {
              batch.set(doc(db, COLLECTION_NAME, item.id), item);
            });
            await batch.commit();
          } catch (err) {
            setSyncError('Gagal inisialisasi data ke Firestore: ' + err.message);
          } finally {
            setSeeding(false);
          }
          return;
        }
        const list = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
        list.sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999));
        setParticipants(list);
        setLoading(false);
      },
      (err) => {
        setSyncError('Koneksi Firestore bermasalah: ' + err.message);
        setLoading(false);
      }
    );
    return () => unsub();
  }, [seeding]);

  function handleUnlockEditor(e) {
    e.preventDefault();
    if (pinInput.trim() === EDITOR_PIN) {
      setIsEditor(true);
      try {
        localStorage.setItem(EDITOR_STORAGE_KEY, 'true');
      } catch {
        // ignore storage errors
      }
      setShowPinModal(false);
      setPinInput('');
      setPinError('');
    } else {
      setPinError('PIN salah. Silakan coba lagi.');
    }
  }

  function handleLockEditor() {
    setIsEditor(false);
    setEditingItem(null);
    try {
      localStorage.removeItem(EDITOR_STORAGE_KEY);
    } catch {
      // ignore storage errors
    }
  }

  // Metrics calculation
  const metrics = useMemo(() => {
    const invitedToko = participants.filter((p) => p.type === 'toko' && !p.isWalkIn);
    const invitedInternal = participants.filter((p) => p.type === 'internal' && !p.isWalkIn);
    const walkIns = participants.filter((p) => p.isWalkIn);

    const tokoCheckedIn = invitedToko.filter((p) => p.status === 'checked_in');
    const tokoInvitedPax = invitedToko.reduce((s, p) => s + (Number(p.invitedPax) || 0), 0);
    const tokoActualPax = tokoCheckedIn.reduce((s, p) => s + (Number(p.actualPax) || 0), 0);

    const internalCheckedIn = invitedInternal.filter((p) => p.status === 'checked_in');
    const internalInvitedPax = invitedInternal.reduce((s, p) => s + (Number(p.invitedPax) || 0), 0);
    const internalActualPax = internalCheckedIn.reduce((s, p) => s + (Number(p.actualPax) || 0), 0);

    const walkInToko = walkIns.filter((p) => p.type === 'toko');
    const walkInInternal = walkIns.filter((p) => p.type === 'internal');
    const walkInOther = walkIns.filter((p) => p.type === 'other');

    const walkInCheckedInPax = walkIns
      .filter((p) => p.status === 'checked_in')
      .reduce((s, p) => s + (Number(p.actualPax) || 0), 0);

    const byWil = WILS.map((wil) => {
      const list = invitedToko.filter((p) => p.wil === wil);
      const checked = list.filter((p) => p.status === 'checked_in');
      const confirmed = list.filter((p) => p.status === 'konfirmasi_hadir');
      const invPax = list.reduce((s, p) => s + (Number(p.invitedPax) || 0), 0);
      const actPax = checked.reduce((s, p) => s + (Number(p.actualPax) || 0), 0);
      const wilWalkIn = walkInToko.filter((p) => p.wil === wil && p.status === 'checked_in');
      const wilWalkInPax = wilWalkIn.reduce((s, p) => s + (Number(p.actualPax) || 0), 0);
      return {
        wil,
        totalToko: list.length,
        checkedToko: checked.length,
        confirmedToko: confirmed.length,
        invPax,
        actPax,
        walkInCount: wilWalkIn.length,
        walkInPax: wilWalkInPax,
      };
    });

    return {
      toko: {
        total: invitedToko.length,
        checked: tokoCheckedIn.length,
        invPax: tokoInvitedPax,
        actPax: tokoActualPax,
      },
      internal: {
        total: invitedInternal.length,
        checked: internalCheckedIn.length,
        invPax: internalInvitedPax,
        actPax: internalActualPax,
      },
      walkIn: {
        total: walkIns.length,
        tokoCount: walkInToko.length,
        internalCount: walkInInternal.length,
        otherCount: walkInOther.length,
        actPax: walkInCheckedInPax,
      },
      byWil,
      grandTotalPax: tokoActualPax + internalActualPax + walkInCheckedInPax,
    };
  }, [participants]);

  // Filtered list for current tab
  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase();
    return participants.filter((p) => {
      if (activeTab === 'toko' && (p.type !== 'toko' || p.isWalkIn)) return false;
      if (activeTab === 'internal' && (p.type !== 'internal' || p.isWalkIn)) return false;
      if (activeTab === 'walkin' && !p.isWalkIn) return false;

      if (activeTab === 'toko' && wilFilter !== 'ALL' && p.wil !== wilFilter) return false;

      if (statusFilter === 'pending' && p.status === 'checked_in') return false;
      if (statusFilter === 'checked_in' && p.status !== 'checked_in') return false;
      if (statusFilter === 'konfirmasi_hadir' && p.status !== 'konfirmasi_hadir') return false;

      if (q) {
        const hay = `${p.nama} ${p.wil} ${p.wilayah} ${p.jabatan} ${p.customCategory} ${p.strata} ${p.lapisan}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [participants, activeTab, wilFilter, statusFilter, search]);

  // Actions (guarded by isEditor)
  async function handleCheckIn(item) {
    if (!isEditor) return;
    const defaultPax = item.actualPax > 0 ? item.actualPax : Math.max(1, Number(item.invitedPax) || 1);
    await updateDoc(doc(db, COLLECTION_NAME, item.id), {
      status: 'checked_in',
      actualPax: defaultPax,
      checkedInAt: new Date().toISOString(),
    });
  }

  async function handleStatusChange(item, newStatus) {
    if (!isEditor) return;
    const updates = { status: newStatus };
    if (newStatus === 'checked_in') {
      updates.actualPax = item.actualPax > 0 ? item.actualPax : Math.max(1, Number(item.invitedPax) || 1);
      updates.checkedInAt = item.checkedInAt || new Date().toISOString();
    } else {
      updates.actualPax = 0;
      updates.checkedInAt = null;
    }
    await updateDoc(doc(db, COLLECTION_NAME, item.id), updates);
  }

  async function handlePaxChange(item, delta) {
    if (!isEditor) return;
    const nextPax = Math.max(0, (Number(item.actualPax) || 0) + delta);
    const updates = { actualPax: nextPax };
    if (nextPax > 0 && item.status !== 'checked_in') {
      updates.status = 'checked_in';
      updates.checkedInAt = new Date().toISOString();
    } else if (nextPax === 0 && item.status === 'checked_in') {
      updates.status = 'belum_konfirmasi';
      updates.checkedInAt = null;
    }
    await updateDoc(doc(db, COLLECTION_NAME, item.id), updates);
  }

  async function handleNotesBlur(item, val) {
    if (!isEditor) return;
    if ((item.notes || '') === val) return;
    await updateDoc(doc(db, COLLECTION_NAME, item.id), { notes: val });
  }

  function openEditModal(item) {
    if (!isEditor) return;
    setEditingItem(item);
    setEditForm({
      nama: item.nama || '',
      wil: item.wil || 'DKI',
      wilayah: item.wilayah || '',
      strata: item.strata || '',
      lapisan: item.lapisan || '',
      jabatan: item.jabatan || '',
      customCategory: item.customCategory || '',
      invitedPax: Number(item.invitedPax) || 0,
    });
  }

  async function handleSaveEdit(e) {
    e.preventDefault();
    if (!isEditor || !editingItem || !editForm.nama.trim()) return;

    const updates = {
      nama: editForm.nama.trim().toUpperCase(),
    };

    if (!editingItem.isWalkIn) {
      updates.invitedPax = Math.max(0, Number(editForm.invitedPax) || 0);
    }

    if (editingItem.type === 'toko') {
      updates.wil = editForm.wil;
      updates.wilayah = editForm.wilayah.trim().toUpperCase();
      updates.strata = editForm.strata.trim();
      updates.lapisan = editForm.lapisan.trim();
    } else {
      updates.jabatan = editForm.jabatan.trim().toUpperCase();
      if (editingItem.type === 'other') {
        updates.customCategory = editForm.customCategory.trim() || 'Tambahan';
      }
    }

    await updateDoc(doc(db, COLLECTION_NAME, editingItem.id), updates);
    setEditingItem(null);
  }

  async function handleDeleteParticipant(item) {
    if (!isEditor || !item) return;
    const label = item.isWalkIn ? 'peserta walk-in' : item.type === 'toko' ? 'toko undangan' : 'peserta undangan';
    if (!window.confirm(`Hapus permanen ${label} "${item.nama}" dari daftar?`)) return;
    await deleteDoc(doc(db, COLLECTION_NAME, item.id));
    if (editingItem?.id === item.id) {
      setEditingItem(null);
    }
  }

  async function handleAddWalkIn(e) {
    e.preventDefault();
    if (!isEditor || !newForm.nama.trim()) return;
    const id = `walkin-${Date.now()}`;
    const payload = {
      id,
      order: 1000 + Date.now(),
      type: newForm.type,
      isWalkIn: true,
      nama: newForm.nama.trim().toUpperCase(),
      wil: newForm.type === 'toko' ? newForm.wil : '',
      wilayah: newForm.type === 'toko' ? newForm.wilayah.trim().toUpperCase() : '',
      rt2: '',
      strata: newForm.type === 'toko' ? newForm.strata.trim() : '',
      lapisan: newForm.type === 'toko' ? newForm.lapisan.trim() : '',
      jabatan: newForm.type !== 'toko' ? newForm.jabatan.trim().toUpperCase() : '',
      customCategory: newForm.type === 'other' ? newForm.customCategory.trim() || 'Tambahan' : '',
      invitation: false,
      invitedPax: 0,
      actualPax: Math.max(1, Number(newForm.actualPax) || 1),
      status: 'checked_in',
      checkedInAt: new Date().toISOString(),
      notes: newForm.notes.trim(),
    };
    await setDoc(doc(db, COLLECTION_NAME, id), payload);
    setShowAddModal(false);
    setActiveTab('walkin');
    setNewForm({
      type: 'toko',
      nama: '',
      wil: 'DKI',
      wilayah: '',
      strata: '',
      lapisan: '',
      jabatan: '',
      customCategory: 'VIP / Tamu',
      actualPax: 1,
      notes: '',
    });
  }

  function handleExportExcel() {
    const wb = XLSX.utils.book_new();

    const rekapRows = [
      ['REKAP KEHADIRAN — PHINISI ICELAND 20TH (7 DEC)'],
      ['Waktu Export', new Date().toLocaleString('id-ID')],
      [],
      ['Kategori', 'Target Entitas', 'Hadir Entitas', '% Entitas', 'Target PAX', 'PAX Aktual', '% PAX'],
      [
        'Toko Undangan (Total)',
        metrics.toko.total,
        metrics.toko.checked,
        `${pct(metrics.toko.checked, metrics.toko.total)}%`,
        metrics.toko.invPax,
        metrics.toko.actPax,
        `${pct(metrics.toko.actPax, metrics.toko.invPax)}%`,
      ],
      ...metrics.byWil.map((w) => [
        `  - WIL ${w.wil}`,
        w.totalToko,
        w.checkedToko,
        `${pct(w.checkedToko, w.totalToko)}%`,
        w.invPax,
        w.actPax,
        `${pct(w.actPax, w.invPax)}%`,
      ]),
      [
        'Internal & AB1 Undangan',
        metrics.internal.total,
        metrics.internal.checked,
        `${pct(metrics.internal.checked, metrics.internal.total)}%`,
        metrics.internal.invPax,
        metrics.internal.actPax,
        `${pct(metrics.internal.actPax, metrics.internal.invPax)}%`,
      ],
      [
        'Walk-in & Kategori Tambahan (Terpisah)',
        '-',
        metrics.walkIn.total,
        '-',
        '-',
        metrics.walkIn.actPax,
        '-',
      ],
      [],
      ['GRAND TOTAL ORANG DI LOKASI (PAX AKTUAL)', '', '', '', '', metrics.grandTotalPax, ''],
    ];
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rekapRows), 'Rekap Persentase');

    const tokoRows = participants
      .filter((p) => p.type === 'toko' && !p.isWalkIn)
      .map((p, i) => ({
        No: i + 1,
        WIL: p.wil,
        Wilayah: p.wilayah,
        'Nama Toko': p.nama,
        Strata: p.strata,
        Lapisan: p.lapisan,
        'Jatah PAX': p.invitedPax,
        'PAX Aktual': p.actualPax,
        Status: STATUS_OPTIONS.find((s) => s.value === p.status)?.label || p.status,
        'Waktu Check-in': formatTime(p.checkedInAt),
        Catatan: p.notes || '',
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(tokoRows), 'Daftar Toko');

    const intRows = participants
      .filter((p) => p.type === 'internal' && !p.isWalkIn)
      .map((p, i) => ({
        No: i + 1,
        Nama: p.nama,
        Jabatan: p.jabatan,
        'Jatah PAX': p.invitedPax,
        'PAX Aktual': p.actualPax,
        Status: STATUS_OPTIONS.find((s) => s.value === p.status)?.label || p.status,
        'Waktu Check-in': formatTime(p.checkedInAt),
        Catatan: p.notes || '',
      }));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(intRows), 'Daftar Internal');

    const walkRows = participants
      .filter((p) => p.isWalkIn)
      .map((p, i) => ({
        No: i + 1,
        Kategori: p.type === 'toko' ? 'Walk-in Toko' : p.type === 'internal' ? 'Walk-in Internal' : p.customCategory || 'Tambahan',
        Nama: p.nama,
        'WIL / Jabatan': p.type === 'toko' ? `${p.wil} ${p.wilayah ? '- ' + p.wilayah : ''}` : p.jabatan,
        'PAX Aktual': p.actualPax,
        'Waktu Check-in': formatTime(p.checkedInAt),
        Catatan: p.notes || '',
      }));
    XLSX.utils.book_append_sheet(
      wb,
      XLSX.utils.json_to_sheet(walkRows.length ? walkRows : [{ Info: 'Belum ada peserta walk-in' }]),
      'Walk-in & Tambahan'
    );

    XLSX.writeFile(wb, `Rekap_Presensi_Phinisi_Iceland_20th_${new Date().toISOString().slice(0, 10)}.xlsx`);
  }

  return (
    <div className="min-h-screen bg-slate-50 pb-16">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
                Phinisi – Iceland 20th
              </h1>
              {syncError ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-medium text-rose-700">
                  <WifiOff className="h-3.5 w-3.5" /> Offline
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
                  <Wifi className="h-3.5 w-3.5" /> Live Sync
                </span>
              )}
              {isEditor ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 px-2.5 py-0.5 text-xs font-semibold text-indigo-700">
                  <Unlock className="h-3 w-3" /> Editor
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-600">
                  <Eye className="h-3 w-3" /> Viewer
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">Dashboard & Presensi Kehadiran • 7 Desember (DKI – BTN – BDB)</p>
          </div>

          <div className="flex items-center gap-2">
            {isEditor ? (
              <>
                <button
                  onClick={() => setShowAddModal(true)}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-indigo-600 px-3.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 active:scale-[0.98]"
                >
                  <UserPlus className="h-4 w-4" />
                  <span>Walk-in</span>
                </button>
                <button
                  onClick={handleLockEditor}
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-amber-300 bg-amber-50 px-3 text-sm font-semibold text-amber-800 hover:bg-amber-100"
                  title="Kembali ke Mode Viewer"
                >
                  <Lock className="h-4 w-4" />
                  <span className="hidden sm:inline">Kunci</span>
                </button>
              </>
            ) : (
              <button
                onClick={() => {
                  setPinInput('');
                  setPinError('');
                  setShowPinModal(true);
                }}
                className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-800 active:scale-[0.98]"
              >
                <Lock className="h-4 w-4" />
                <span>Masuk Editor</span>
              </button>
            )}

            <button
              onClick={handleExportExcel}
              className="inline-flex h-10 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 active:scale-[0.98]"
            >
              <Download className="h-4 w-4" />
              <span className="hidden sm:inline">Export Excel</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5">
        {syncError && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
            {syncError}
          </div>
        )}

        {/* Top Summary Cards */}
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Toko Undangan</span>
              <Store className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">
                {pct(metrics.toko.checked, metrics.toko.total)}%
              </span>
              <span className="text-xs font-medium text-slate-500">
                ({metrics.toko.checked}/{metrics.toko.total} Toko)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-indigo-600 transition-all"
                style={{ width: `${Math.min(100, Number(pct(metrics.toko.checked, metrics.toko.total)))}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              PAX Hadir: <strong className="text-slate-900">{pct(metrics.toko.actPax, metrics.toko.invPax)}%</strong>{' '}
              ({metrics.toko.actPax}/{metrics.toko.invPax} PAX)
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Internal & AB1</span>
              <Users className="h-4 w-4 text-sky-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">
                {pct(metrics.internal.checked, metrics.internal.total)}%
              </span>
              <span className="text-xs font-medium text-slate-500">
                ({metrics.internal.checked}/{metrics.internal.total} Org)
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-sky-500 transition-all"
                style={{ width: `${Math.min(100, Number(pct(metrics.internal.checked, metrics.internal.total)))}%` }}
              />
            </div>
            <p className="mt-2 text-xs text-slate-600">
              PAX Hadir: <strong className="text-slate-900">{pct(metrics.internal.actPax, metrics.internal.invPax)}%</strong>{' '}
              ({metrics.internal.actPax}/{metrics.internal.invPax} PAX)
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">Walk-in / Tambahan</span>
              <Sparkles className="h-4 w-4 text-amber-500" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-2xl font-bold text-slate-900">{metrics.walkIn.actPax}</span>
              <span className="text-xs font-medium text-slate-500">PAX Tambahan</span>
            </div>
            <p className="mt-3 text-xs text-slate-600">
              Toko: <strong>{metrics.walkIn.tokoCount}</strong> • Internal: <strong>{metrics.walkIn.internalCount}</strong> • Lainnya: <strong>{metrics.walkIn.otherCount}</strong>
            </p>
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-800">Total Orang di Lokasi</span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-3xl font-extrabold text-emerald-900">{metrics.grandTotalPax}</span>
              <span className="text-xs font-semibold text-emerald-700">PAX Aktual</span>
            </div>
            <p className="mt-2 text-xs text-emerald-800">
              Gabungan Toko + Internal + Walk-in
            </p>
          </div>
        </section>

        {/* Breakdown 3 WIL Utama */}
        <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {metrics.byWil.map((w) => (
            <div key={w.wil} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                  WIL {w.wil}
                </span>
                <span className="text-xs text-slate-500">H-1 Konfirmasi: {w.confirmedToko}</span>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <div className="text-[11px] font-medium text-slate-500">% Toko Hadir</div>
                  <div className="text-lg font-bold text-slate-900">{pct(w.checkedToko, w.totalToko)}%</div>
                  <div className="text-xs text-slate-500">{w.checkedToko} / {w.totalToko} Toko</div>
                </div>
                <div className="rounded-xl bg-slate-50 p-2.5">
                  <div className="text-[11px] font-medium text-slate-500">% PAX Hadir</div>
                  <div className="text-lg font-bold text-indigo-700">{pct(w.actPax, w.invPax)}%</div>
                  <div className="text-xs text-slate-500">{w.actPax} / {w.invPax} PAX</div>
                </div>
              </div>
              {w.walkInCount > 0 && (
                <div className="mt-2 text-xs font-medium text-amber-700">
                  + {w.walkInCount} Toko Walk-in ({w.walkInPax} PAX)
                </div>
              )}
            </div>
          ))}
        </section>

        {/* Registration List Section */}
        <section className="rounded-2xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-4 pt-3">
            <div className="flex gap-1">
              {[
                { key: 'toko', label: `Toko (${metrics.toko.total})` },
                { key: 'internal', label: `Internal & AB1 (${metrics.internal.total})` },
                { key: 'walkin', label: `Walk-in / Tambahan (${metrics.walkIn.total})` },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setActiveTab(t.key)}
                  className={`border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors ${
                    activeTab === t.key
                      ? 'border-indigo-600 text-indigo-600'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-col gap-3 border-b border-slate-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama toko, peserta, wilayah, atau jabatan..."
                className="h-11 w-full rounded-xl border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm focus:border-indigo-500 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {activeTab === 'toko' && (
                <select
                  value={wilFilter}
                  onChange={(e) => setWilFilter(e.target.value)}
                  className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">Semua WIL</option>
                  {WILS.map((w) => (
                    <option key={w} value={w}>WIL {w}</option>
                  ))}
                </select>
              )}

              {[
                { key: 'all', label: 'Semua' },
                { key: 'pending', label: 'Belum Hadir' },
                { key: 'konfirmasi_hadir', label: 'Konfirmasi H-1' },
                { key: 'checked_in', label: 'Sudah Check-in' },
              ].map((f) => (
                <button
                  key={f.key}
                  onClick={() => setStatusFilter(f.key)}
                  className={`h-10 rounded-lg px-3 text-xs font-semibold transition-colors ${
                    statusFilter === f.key
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-slate-100">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Memuat data real-time dari Firebase...</div>
            ) : filteredList.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">Tidak ada peserta yang sesuai filter.</div>
            ) : (
              filteredList.map((item) => {
                const isChecked = item.status === 'checked_in';
                const extraPax = !item.isWalkIn && item.actualPax > item.invitedPax ? item.actualPax - item.invitedPax : 0;
                const statusMeta = STATUS_OPTIONS.find((s) => s.value === item.status) || STATUS_OPTIONS[0];

                return (
                  <div
                    key={item.id}
                    className={`flex flex-col gap-3 p-4 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      isChecked ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                    }`}
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-slate-900">{item.nama}</span>
                        {item.wil && (
                          <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-bold text-slate-700">
                            {item.wil}
                          </span>
                        )}
                        {item.isWalkIn && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[11px] font-bold text-amber-800">
                            WALK-IN {item.customCategory ? `• ${item.customCategory}` : ''}
                          </span>
                        )}
                        <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusMeta.badge}`}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        {item.type === 'toko' ? (
                          <>
                            {item.wilayah && <span>{item.wilayah}</span>}
                            {item.strata && <span>• {item.strata}</span>}
                            {item.lapisan && <span>• {item.lapisan}</span>}
                            {!item.isWalkIn && <span>• Jatah: {item.invitedPax} PAX</span>}
                          </>
                        ) : (
                          <>
                            {item.jabatan && <span>{item.jabatan}</span>}
                            {!item.isWalkIn && <span>• Jatah: {item.invitedPax} PAX</span>}
                          </>
                        )}
                        {item.checkedInAt && (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <Clock className="h-3 w-3" /> {formatTime(item.checkedInAt)}
                          </span>
                        )}
                      </div>

                      {isEditor ? (
                        <input
                          type="text"
                          defaultValue={item.notes || ''}
                          onBlur={(e) => handleNotesBlur(item, e.target.value)}
                          placeholder="Tambah catatan singkat (opsional)..."
                          className="mt-1 w-full max-w-md rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs text-slate-600 hover:border-slate-200 focus:border-indigo-400 focus:bg-white focus:outline-none"
                        />
                      ) : (
                        item.notes && (
                          <p className="text-xs italic text-slate-500">Catatan: {item.notes}</p>
                        )
                      )}
                    </div>

                    {/* Controls: Editor vs Viewer */}
                    {isEditor ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={item.status}
                          onChange={(e) => handleStatusChange(item, e.target.value)}
                          className="h-11 rounded-xl border border-slate-300 bg-white px-2.5 text-xs font-semibold text-slate-700"
                        >
                          {STATUS_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>

                        <div className="flex items-center rounded-xl border border-slate-300 bg-white">
                          <button
                            onClick={() => handlePaxChange(item, -1)}
                            className="flex h-11 w-11 items-center justify-center text-slate-600 hover:bg-slate-100 active:bg-slate-200"
                            aria-label="Kurangi PAX"
                          >
                            <Minus className="h-4 w-4" />
                          </button>
                          <div className="min-w-[3.2rem] px-1 text-center">
                            <div className="text-sm font-bold text-slate-900">{item.actualPax}</div>
                            <div className="text-[10px] leading-none text-slate-500">
                              {extraPax > 0 ? <span className="font-bold text-amber-600">+{extraPax} ekstra</span> : 'PAX'}
                            </div>
                          </div>
                          <button
                            onClick={() => handlePaxChange(item, 1)}
                            className="flex h-11 w-11 items-center justify-center text-slate-600 hover:bg-slate-100 active:bg-slate-200"
                            aria-label="Tambah PAX"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>

                        {!isChecked ? (
                          <button
                            onClick={() => handleCheckIn(item)}
                            className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-emerald-600 px-4 text-sm font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98]"
                          >
                            <CheckCircle2 className="h-4 w-4" />
                            Check-in
                          </button>
                        ) : (
                          <button
                            onClick={() => handleStatusChange(item, 'belum_konfirmasi')}
                            className="inline-flex h-11 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                          >
                            <XCircle className="h-4 w-4" /> Batal
                          </button>
                        )}

                        <button
                          onClick={() => openEditModal(item)}
                          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-600 hover:border-indigo-400 hover:text-indigo-600"
                          title="Edit Data / Jatah PAX / Hapus"
                          aria-label={`Edit ${item.nama}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2">
                        <div className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-right">
                          <div className="text-xs font-bold text-slate-900">{item.actualPax} PAX</div>
                          <div className="text-[10px] text-slate-500">
                            {extraPax > 0 ? (
                              <span className="font-bold text-amber-600">+{extraPax} ekstra</span>
                            ) : isChecked ? (
                              'Aktual hadir'
                            ) : (
                              'Belum hadir'
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </section>
      </main>

      {/* PIN Modal untuk Masuk Mode Editor */}
      {showPinModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4 text-indigo-600" />
                <h2 className="text-base font-bold text-slate-900">Masuk Mode Editor</h2>
              </div>
              <button
                onClick={() => setShowPinModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleUnlockEditor} className="mt-4 space-y-3">
              <p className="text-xs text-slate-600">
                Masukkan PIN panitia untuk mengaktifkan tombol check-in, edit data, ubah PAX, dan tambah peserta walk-in.
              </p>
              <input
                type="password"
                inputMode="numeric"
                autoFocus
                value={pinInput}
                onChange={(e) => {
                  setPinInput(e.target.value);
                  setPinError('');
                }}
                placeholder="Masukkan PIN panitia"
                className="h-12 w-full rounded-xl border border-slate-300 px-3 text-center text-lg font-bold tracking-widest focus:border-indigo-500 focus:outline-none"
              />
              {pinError && <p className="text-xs font-semibold text-rose-600">{pinError}</p>}
              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowPinModal(false)}
                  className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-11 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  Buka Akses
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Data & Hapus Modal (2-Langkah) */}
      {editingItem && isEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">
                Edit Data {editingItem.type === 'toko' ? 'Toko' : 'Peserta'}
              </h2>
              <button
                onClick={() => setEditingItem(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {editingItem.type === 'toko' ? 'Nama Toko *' : 'Nama Peserta *'}
                </label>
                <input
                  required
                  type="text"
                  value={editForm.nama}
                  onChange={(e) => setEditForm((f) => ({ ...f, nama: e.target.value }))}
                  className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-semibold focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {!editingItem.isWalkIn && (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Jatah PAX Undangan *
                  </label>
                  <input
                    required
                    type="number"
                    min="0"
                    value={editForm.invitedPax}
                    onChange={(e) => setEditForm((f) => ({ ...f, invitedPax: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-bold focus:border-indigo-500 focus:outline-none"
                  />
                </div>
              )}

              {editingItem.type === 'toko' ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">WIL *</label>
                      <select
                        value={editForm.wil}
                        onChange={(e) => setEditForm((f) => ({ ...f, wil: e.target.value }))}
                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                      >
                        {WILS.map((w) => (
                          <option key={w} value={w}>{w}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Kota / Wilayah</label>
                      <input
                        type="text"
                        value={editForm.wilayah}
                        onChange={(e) => setEditForm((f) => ({ ...f, wilayah: e.target.value }))}
                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Strata</label>
                      <input
                        type="text"
                        value={editForm.strata}
                        onChange={(e) => setEditForm((f) => ({ ...f, strata: e.target.value }))}
                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Lapisan</label>
                      <input
                        type="text"
                        value={editForm.lapisan}
                        onChange={(e) => setEditForm((f) => ({ ...f, lapisan: e.target.value }))}
                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                      />
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {editingItem.type === 'other' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori Tambahan</label>
                      <input
                        type="text"
                        value={editForm.customCategory}
                        onChange={(e) => setEditForm((f) => ({ ...f, customCategory: e.target.value }))}
                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Jabatan / Keterangan</label>
                    <input
                      type="text"
                      value={editForm.jabatan}
                      onChange={(e) => setEditForm((f) => ({ ...f, jabatan: e.target.value }))}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                  </div>
                </>
              )}

              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  onClick={() => handleDeleteParticipant(editingItem)}
                  className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 text-sm font-semibold text-rose-700 hover:bg-rose-100"
                >
                  <Trash2 className="h-4 w-4" />
                  <span>Hapus Data</span>
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setEditingItem(null)}
                    className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    className="h-11 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700"
                  >
                    Simpan
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Walk-in Modal */}
      {showAddModal && isEditor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Tambah Peserta Baru (Walk-in)</h2>
              <button onClick={() => setShowAddModal(false)} className="rounded-lg p-1 text-slate-400 hover:bg-slate-100">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleAddWalkIn} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">Kategori Peserta</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { key: 'toko', label: 'Toko Baru' },
                    { key: 'internal', label: 'Internal' },
                    { key: 'other', label: 'Tambahan' },
                  ].map((opt) => (
                    <button
                      type="button"
                      key={opt.key}
                      onClick={() => setNewForm((f) => ({ ...f, type: opt.key }))}
                      className={`h-10 rounded-xl border text-xs font-bold ${
                        newForm.type === opt.key
                          ? 'border-indigo-600 bg-indigo-50 text-indigo-700'
                          : 'border-slate-200 text-slate-600'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  {newForm.type === 'toko' ? 'Nama Toko *' : 'Nama Peserta *'}
                </label>
                <input
                  required
                  type="text"
                  value={newForm.nama}
                  onChange={(e) => setNewForm((f) => ({ ...f, nama: e.target.value }))}
                  className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm focus:border-indigo-500 focus:outline-none"
                  placeholder={newForm.type === 'toko' ? 'Contoh: TOKO MAJU JAYA' : 'Contoh: BUDI SANTOSO'}
                />
              </div>

              {newForm.type === 'toko' ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">WIL *</label>
                    <select
                      value={newForm.wil}
                      onChange={(e) => setNewForm((f) => ({ ...f, wil: e.target.value }))}
                      className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                    >
                      {WILS.map((w) => (
                        <option key={w} value={w}>{w}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Kota / Wilayah</label>
                    <input
                      type="text"
                      value={newForm.wilayah}
                      onChange={(e) => setNewForm((f) => ({ ...f, wilayah: e.target.value }))}
                      placeholder="Jakarta / Bekasi..."
                      className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                  </div>
                </div>
              ) : (
                <>
                  {newForm.type === 'other' && (
                    <div>
                      <label className="mb-1 block text-xs font-semibold text-slate-700">Nama Kategori Tambahan</label>
                      <input
                        type="text"
                        value={newForm.customCategory}
                        onChange={(e) => setNewForm((f) => ({ ...f, customCategory: e.target.value }))}
                        placeholder="VIP / Vendor / Media..."
                        className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                      />
                    </div>
                  )}
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-slate-700">Jabatan / Keterangan</label>
                    <input
                      type="text"
                      value={newForm.jabatan}
                      onChange={(e) => setNewForm((f) => ({ ...f, jabatan: e.target.value }))}
                      placeholder="Contoh: TEAM EVENT / VIP"
                      className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                    />
                  </div>
                </>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">PAX Aktual Masuk *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    value={newForm.actualPax}
                    onChange={(e) => setNewForm((f) => ({ ...f, actualPax: e.target.value }))}
                    className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Catatan</label>
                  <input
                    type="text"
                    value={newForm.notes}
                    onChange={(e) => setNewForm((f) => ({ ...f, notes: e.target.value }))}
                    placeholder="Opsional..."
                    className="h-11 w-full rounded-xl border border-slate-300 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="h-11 rounded-xl border border-slate-300 px-4 text-sm font-semibold text-slate-700"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="h-11 rounded-xl bg-indigo-600 px-5 text-sm font-bold text-white hover:bg-indigo-700"
                >
                  Simpan & Check-in
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
