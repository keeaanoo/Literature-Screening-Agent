# NLP Literature Screening Agent

Aplikasi web untuk membantu penyaringan awal paper berdasarkan relevansinya dengan topik penelitian. Pengguna dapat memasukkan judul dan abstrak secara manual atau mengunggah PDF; backend membandingkan teks paper dengan topik menggunakan model Cross-Encoder.

> Hasil screening adalah petunjuk awal, bukan pengganti pembacaan paper atau evaluasi akademik.

Untuk penjelasan lebih mendalam tentang Cross-Encoder, sigmoid, skor, dan batasan model, baca [Panduan Cara Kerja Model](docs/panduan-cara-kerja-model.md).

## Fitur

- Membandingkan topik penelitian dengan judul dan abstrak paper.
- Menerima PDF dan mengekstrak teks dari halaman pertamanya.
- Menampilkan keputusan `RELEVANT` atau `NOT RELEVANT`, skor dalam persen, skor model, dan ambang keputusan 50%.
- UI responsif berbahasa Indonesia dengan penanganan loading dan error.

## Cara Kerja

1. Masukkan topik atau judul penelitian.
2. Masukkan judul dan abstrak paper, atau unggah file PDF.
3. Backend memasangkan topik dan teks paper, lalu menghitung skor menggunakan `cross-encoder/ms-marco-MiniLM-L-6-v2`.
4. Aktivasi sigmoid menghasilkan skor dalam rentang 0–1. Skor minimal `0.5` diberi verdict `RELEVANT`; skor di bawahnya diberi `NOT RELEVANT`.
5. API mengembalikan skor sebagai persentase (`confidence`) dan skor mentah (`raw_score`).

Nilai `confidence` adalah skor model yang dikonversi ke persen, bukan probabilitas terkalibrasi bahwa paper benar-benar relevan.

## Teknologi

- **Frontend:** React, Vite, Tailwind CSS, komponen Shadcn/UI, dan ikon Lucide.
- **Backend:** FastAPI dan Pydantic.
- **Pemrosesan bahasa:** Sentence Transformers, PyTorch, dan model Cross-Encoder MS MARCO.
- **Ekstraksi PDF:** `pypdf`.

## Struktur Proyek

```text
.
├── backend/
│   └── main.py                 # API FastAPI dan pemuatan model
├── docs/
│   └── panduan-cara-kerja-model.md
├── frontend/
│   ├── public/
│   │   └── favicon.svg
│   ├── src/
│   │   ├── components/ui/      # Komponen UI
│   │   ├── App.jsx             # Alur input, request API, dan hasil
│   │   ├── index.css           # Token tema dan style global
│   │   └── main.jsx            # Entry point React
│   ├── package.json
│   └── vite.config.js
└── README.md
```

## Prasyarat

- Python 3.10 atau lebih baru.
- Node.js `^20.19.0` atau `>=22.12.0` dan npm (sesuai persyaratan Vite 8).
- Koneksi internet saat pertama kali menjalankan backend untuk mengunduh model dari Hugging Face.

## Menjalankan Secara Lokal

Jalankan backend dan frontend di dua terminal terpisah dari direktori root proyek.

### 1. Backend

Di PowerShell:

```powershell
cd backend
py -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
python -m pip install fastapi "uvicorn[standard]" python-multipart pypdf sentence-transformers torch
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
```

API berjalan di `http://127.0.0.1:8000`. Dokumentasi interaktif tersedia di `http://127.0.0.1:8000/docs`.

Pada peluncuran pertama, backend memuat model dan mungkin mengunduh bobotnya, sehingga proses startup dapat memerlukan waktu dan ruang penyimpanan tambahan. Model dijalankan oleh backend lokal; perangkat dengan GPU dapat memerlukan instalasi PyTorch yang sesuai dengan konfigurasi CUDA-nya.

### 2. Frontend

Di terminal lain:

```powershell
cd frontend
npm ci
npm run dev
```

Buka URL yang ditampilkan Vite, biasanya `http://localhost:5173`.

Frontend saat ini mengirim request ke `http://127.0.0.1:8000`. Jika backend dijalankan di alamat lain, sesuaikan `API_URL` di `frontend/src/App.jsx` dan konfigurasi CORS backend.

### Perintah Frontend

Jalankan dari direktori `frontend`:

```powershell
npm run dev      # Server pengembangan
npm run build    # Build produksi ke frontend/dist
npm run preview  # Meninjau build produksi secara lokal
npm run lint     # Pemeriksaan lint
```

## API

### `POST /api/check`

Memeriksa paper dari teks manual. Kirim JSON:

```json
{
  "research_topic": "Deteksi berita palsu di media sosial",
  "paper_title": "Detecting Fake News on Social Media",
  "paper_abstract": "This study evaluates machine learning methods for identifying fake news."
}
```

Contoh dengan PowerShell:

```powershell
Invoke-RestMethod `
  -Uri "http://127.0.0.1:8000/api/check" `
  -Method Post `
  -ContentType "application/json" `
  -Body '{"research_topic":"Deteksi berita palsu","paper_title":"Detecting Fake News","paper_abstract":"This study evaluates methods for detecting fake news."}'
```

### `POST /api/check-pdf`

Memeriksa paper dari unggahan PDF dengan `multipart/form-data`:

- `research_topic`: teks topik penelitian.
- `file`: file dengan ekstensi `.pdf`.

Contoh:

```powershell
curl.exe -X POST "http://127.0.0.1:8000/api/check-pdf" `
  -F "research_topic=Deteksi berita palsu di media sosial" `
  -F "file=@C:\path\to\paper.pdf;type=application/pdf"
```

Backend hanya membaca halaman pertama dan memakai maksimal 2.000 karakter teks hasil ekstraksi. PDF hasil scan gambar belum didukung OCR. File yang bukan PDF, tidak dapat dibaca, tidak memiliki halaman, atau tidak menghasilkan teks yang bisa diekstrak akan ditolak dengan HTTP 400 dan pesan error.

### Format Respons

Kedua endpoint mengembalikan bentuk respons yang sama:

```json
{
  "verdict": "RELEVANT",
  "confidence": 82.4,
  "raw_score": 0.824
}
```

- `verdict`: `RELEVANT` jika skor mentah `>= 0.5`, selain itu `NOT RELEVANT`.
- `confidence`: skor mentah dikali 100 dan dibulatkan menjadi dua angka desimal.
- `raw_score`: skor model dibulatkan menjadi empat angka desimal.

## Catatan Penggunaan dan Batasan

- Skor model mengukur relevansi pasangan teks dan topik; hasilnya tidak menjamin kualitas, kelayakan metodologi, atau validitas ilmiah paper.
- Pemeriksaan PDF terbatas pada satu halaman pertama dan tidak melakukan OCR atau membaca metadata bibliografi.
- Backend mengaktifkan CORS untuk semua origin, method, dan header demi kemudahan pengembangan. Batasi origin dan tambahkan autentikasi serta kontrol unggahan sebelum mengekspos layanan ke jaringan publik.
- Backend belum menyediakan autentikasi, penyimpanan riwayat screening, atau database.
