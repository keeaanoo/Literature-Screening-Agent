# Panduan Pribadi: Cara Kerja Model Screening

Dokumen ini menjelaskan apa yang terjadi saat aplikasi membandingkan topik penelitian dengan sebuah paper. Fokusnya pada model dan alur backend, bukan tutorial machine learning umum.

## Ringkasan singkat

Aplikasi menggunakan **Cross-Encoder** yang sudah dilatih sebelumnya, yaitu `cross-encoder/ms-marco-MiniLM-L-6-v2`.

Model menerima dua teks sekaligus:

1. **Query**: topik penelitian.
2. **Passage**: judul dan abstrak paper, atau teks dari halaman pertama PDF.

Model menghasilkan satu skor. Backend menerapkan sigmoid pada skor tersebut, lalu membandingkan hasilnya dengan ambang `0.5`:

```text
skor >= 0.5  -> RELEVANT
skor <  0.5  -> NOT RELEVANT
```

Ini adalah **inferensi** menggunakan model yang sudah dilatih. Aplikasi tidak melatih ulang model pada paper atau topik yang dimasukkan pengguna.

## Apa itu Cross-Encoder?

Cross-Encoder membaca query dan passage **bersama-sama**. Dengan begitu, representasi kata pada satu teks dapat dipengaruhi oleh kata-kata di teks lain selama model memproses pasangan tersebut. Ini berbeda dari pendekatan Bi-Encoder yang membuat embedding untuk masing-masing teks secara terpisah lalu membandingkan embedding, misalnya dengan cosine similarity.

Secara konseptual, pasangan masukan disiapkan seperti urutan token BERT:

```text
[CLS] topik penelitian [SEP] teks paper [SEP]
```

Tokenizer mengubah teks menjadi token-token yang dapat diproses model. Cross-Encoder kemudian menghasilkan skor untuk pasangan itu. Karena kedua teks harus diproses bersama untuk setiap perbandingan, pendekatan ini cocok untuk menilai satu kandidat atau me-rerank sejumlah kandidat, tetapi lebih mahal daripada membandingkan embedding yang sudah dihitung sebelumnya jika harus memeriksa koleksi yang sangat besar.

## Model yang digunakan

Model ini berasal dari keluarga MiniLM dan dilatih untuk tugas **MS MARCO Passage Ranking**. Pola penggunaan aslinya mirip pencarian informasi: berikan sebuah query dan passage, beri skor, lalu urutkan passage berdasarkan skor.

Konfigurasi model yang tersedia di proyek menunjukkan arsitektur BERT dengan 6 layer, ukuran hidden 384, dan panjang urutan maksimum 512 token. Model card menyebut sekitar 22,7 juta parameter. Angka-angka ini menjelaskan ukuran model, tetapi bukan jaminan akurasi pada topik tertentu.

Implikasi pentingnya: model ini belajar menilai kecocokan query-passage untuk ranking pencarian umum. Ia **bukan** model khusus untuk seluruh bidang akademik, dan bukan klasifikator yang sudah dikalibrasi untuk memutuskan kelayakan paper berdasarkan standar riset kita.

## Alur model dalam aplikasi

```text
Browser
  │
  ├─ teks manual: topik + judul + abstrak
  │                 atau
  └─ PDF: topik + ekstraksi halaman pertama
           │
           ▼
FastAPI membentuk pasangan (topik, teks paper)
           │
           ▼
CrossEncoder.predict(...)
           │
           ├─ tokenisasi pasangan
           ├─ model menghasilkan skor mentah/logit
           └─ sigmoid mengubah skor menjadi nilai 0–1
           │
           ▼
Backend memilih verdict pada ambang 0.5
           │
           ▼
JSON -> UI menampilkan status dan skor
```

### Input teks manual

Pada endpoint `POST /api/check`, backend menggabungkan judul dan abstrak seperti ini:

```text
judul paper

abstrak paper
```

Kemudian backend mengirimkan satu pasangan ke model:

```python
model.predict([(research_topic, paper_text)])
```

Tanda kurung siku berarti model menerima daftar pasangan. Di aplikasi saat ini, hanya ada satu pasangan untuk setiap request.

### Input PDF

Pada endpoint `POST /api/check-pdf`, backend:

1. Memastikan nama file berakhiran `.pdf`.
2. Membaca halaman pertama dengan `pypdf.PdfReader`.
3. Mengambil maksimal 2.000 karakter teks hasil ekstraksi dari halaman itu.
4. Mengirim teks tersebut sebagai passage ke model bersama topik penelitian.

PDF hasil scan yang hanya berisi gambar tidak otomatis dibaca, karena aplikasi belum menjalankan OCR. PDF yang kosong atau tidak menghasilkan teks yang bisa diekstrak menghasilkan HTTP 400.

### Saat backend dinyalakan

Objek model dibuat ketika `backend/main.py` dimuat. Bobot dan tokenizer perlu tersedia secara lokal; jika belum ada di cache, Sentence Transformers akan mengambilnya dari repositori model di Hugging Face. Setelah objek tersebut dibuat, request berikutnya menggunakan objek model yang sama selama proses backend berjalan.

Prediksi dilakukan oleh model lokal di proses backend; kode aplikasi tidak mengirim teks paper ke layanan inferensi Hugging Face. Koneksi internet diperlukan saat bobot atau tokenizer belum tersedia di cache.

## Dari skor model ke angka yang tampil

Model ranking biasanya menghasilkan **logit**, yaitu angka yang belum dibatasi ke rentang 0 sampai 1. Kode backend secara eksplisit memberikan `torch.nn.Sigmoid()` sebagai activation function:

```text
sigmoid(z) = 1 / (1 + e^(-z))
```

Sigmoid memetakan nilai berapa pun ke rentang terbuka 0–1 dan mempertahankan urutan relatif skor. Contoh matematika berikut hanya ilustrasi transformasi, bukan hasil prediksi tertentu:

| Logit `z` | Setelah sigmoid | Persentase tampilan |
|---:|---:|---:|
| -2 | 0.1192 | 11.92% |
| 0 | 0.5000 | 50.00% |
| 2 | 0.8808 | 88.08% |

Karena sigmoid dipakai, logit `0` tepat menjadi skor `0.5`. Backend memakai skor hasil sigmoid ini untuk menentukan verdict.

Di `backend/main.py`, kode memeriksa nama parameter activation yang didukung oleh versi `CrossEncoder` terpasang, lalu memberikan `torch.nn.Sigmoid()`. Pada versi yang menggunakan parameter `activation_fn`, sigmoid ini diterapkan saat `model.predict(...)` mengembalikan skor.

### Makna field respons

Contoh respons API:

```json
{
  "verdict": "RELEVANT",
  "confidence": 82.4,
  "raw_score": 0.824
}
```

- `verdict`: hasil perbandingan **skor sebelum pembulatan** dengan `0.5`.
- `confidence`: skor setelah sigmoid dikali 100 dan dibulatkan ke dua angka desimal.
- `raw_score`: skor setelah sigmoid yang sama, ditampilkan dalam skala 0–1 dan dibulatkan ke empat angka desimal.

> **Catatan nama:** `raw_score` di respons API bukan logit asli sebelum sigmoid. Itu adalah skor model setelah aktivasi sigmoid, tetapi sebelum dikonversi ke persen. Logit pra-sigmoid tidak dikembalikan oleh API.

`confidence` juga **bukan probabilitas terkalibrasi** bahwa sebuah paper benar-benar relevan. Sigmoid hanya mengubah skala skor. Misalnya, angka 82% tidak otomatis berarti 82 dari 100 paper dengan skor demikian akan lolos penilaian akademik.

## Mengapa ambangnya 0.5?

`0.5` adalah aturan keputusan yang dipilih aplikasi. Karena sigmoid monotonik, ambang 0.5 sama dengan memisahkan logit negatif dan positif. Namun, tidak ada bukti bahwa nilai ini adalah ambang terbaik untuk semua bidang penelitian.

Jika sistem akan dipakai untuk penelitian sungguhan, cara yang lebih bertanggung jawab adalah:

1. Kumpulkan sampel paper yang sudah diberi label relevansi oleh manusia.
2. Bandingkan hasil model dengan label tersebut.
3. Periksa kesalahan yang lebih penting bagi kebutuhan screening: paper relevan yang terlewat (*false negative*) atau paper tidak relevan yang lolos (*false positive*).
4. Pilih ambang berdasarkan kebutuhan itu, lalu evaluasi kembali pada data yang tidak digunakan untuk memilih ambang.

Mengubah ambang hanya mengubah keputusan akhir, bukan memperbaiki skor atau melatih model.

## Batasan yang perlu diingat

### Bahasa dan domain

Model card menandai model ini sebagai model berbahasa Inggris. UI aplikasi berbahasa Indonesia, tetapi UI tidak menerjemahkan input. Jika topik atau abstrak berbahasa Indonesia, hasilnya dapat kurang dapat diandalkan dibanding teks berbahasa Inggris.

### Panjang teks

Untuk PDF ada batas ekstraksi 2.000 karakter pada halaman pertama. Setelah itu, tokenizer model juga memiliki batas 512 token untuk keseluruhan pasangan query-passage. Jadi batas karakter PDF tidak sama dengan batas token model, dan teks panjang yang dimasukkan secara manual juga dapat terpotong saat tokenisasi.

### Bukan penilaian akademik lengkap

Skor tidak memeriksa secara khusus kualitas metodologi, validitas eksperimen, kebaruan, kualitas venue, atau apakah kesimpulan paper dapat dipercaya. Gunakan hasil sebagai alat bantu penyaringan awal dan periksa paper secara langsung.

### Bukan pencarian untuk ribuan dokumen

Aplikasi sekarang membandingkan satu topik dengan satu paper per request. Untuk menyaring koleksi sangat besar secara efisien, pola yang umum adalah mengambil kandidat terlebih dahulu dengan pencarian/embedding, lalu menggunakan Cross-Encoder untuk meranking sejumlah kandidat teratas.

## Bagian kode terkait

- [`backend/main.py`](../backend/main.py): memuat model, membuat pasangan teks, menerapkan sigmoid, memutuskan verdict, serta mengekstrak PDF.
- [`frontend/src/App.jsx`](../frontend/src/App.jsx): mengirim request ke API dan menampilkan hasilnya.

## Bacaan lanjutan

- [Model card Cross-Encoder MS MARCO MiniLM L6 v2](https://huggingface.co/cross-encoder/ms-marco-MiniLM-L6-v2)
- [MS MARCO Passage Ranking](https://github.com/microsoft/MSMARCO-Passage-Ranking)
- [Sentence Transformers: Retrieve & Re-Rank](https://www.sbert.net/examples/applications/retrieve_rerank/README.html)
