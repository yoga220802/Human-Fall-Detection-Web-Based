# FallGuard Web Dashboard

Frontend Next.js untuk prototype *privacy-preserving fall detection*. Aplikasi ini belum menjalankan model inference; ia menyediakan UI dan kontrak integrasi API untuk backend FastAPI di laptop, PC RTX 5050, atau cloud.

## Jalankan lokal

```bash
npm install
copy .env.example .env.local
npm run dev
```

Buka `http://localhost:3000`.

## Mengarahkan ke backend

Ubah `.env.local`, kemudian jalankan ulang aplikasi.

```env
NEXT_PUBLIC_API_BASE_URL=https://api.example.com
NEXT_PUBLIC_WS_BASE_URL=wss://api.example.com
```

Kontrak placeholder tersedia di `src/lib/api.ts`:

- `GET /health` untuk cek ketersediaan
- `GET /status` untuk informasi runtime/model
- `POST /inference/sessions` untuk membuat sesi realtime
- `WS /ws/inference/{sessionId}` untuk frame/event inference

Selama backend belum tersedia, dashboard akan menampilkan status offline secara aman.
