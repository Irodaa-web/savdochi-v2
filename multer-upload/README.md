# Multer + Next.js + Express + MongoDB (Compass)

## Talablar
- Node.js 18+
- MongoDB Community Server (lokal) + MongoDB Compass

## 1. MongoDB
MongoDB Community Server o'rnatilgan va ishlab turgan bo'lsin.
Compass'ni oching → `mongodb://127.0.0.1:27017` ga ulaning (Connect).
`multer_demo` bazasi birinchi yuklashda o'zi yaratiladi.

## 2. Backend (port 5000)
```bash
cd backend
npm install
npm run dev
```
`✅ MongoDB ulandi` yozuvi chiqishi kerak. Sozlamalar `backend/.env` faylida.

## 3. Frontend (port 3000)
Yangi terminalda:
```bash
cd frontend
npm install
npm run dev
```
Brauzerda: http://localhost:3000

## Qanday ishlaydi
- **Profil rasmi** (markazdagi doira) — bosganda faqat rasm tanlanadi.
  Multer: `uploadAvatar.single("avatar")` + `fileFilter` (faqat `image/*`).
  → `profiles` kolleksiyasiga yoziladi.
- **Fayl input** (pastda) — istalgan tur: PDF, SVG, PPTX, DOCX, XLSX, ZIP...
  Multer: `uploadFiles.array("files", 10)`, 15MB gacha.
  → `files` kolleksiyasiga yoziladi.
- `multer.memoryStorage()` — fayl Buffer bo'lib keladi va to'g'ridan-to'g'ri MongoDB ga saqlanadi.
- Fayl nomiga bossangiz — yuklab olinadi, 🗑 — o'chiriladi.

Compass'da `multer_demo` → `files` / `profiles` kolleksiyalarida ko'rasiz (Refresh bosing).

## API
| Metod | Yo'l | Vazifa |
|---|---|---|
| GET | /api/profile | profil ma'lumoti |
| POST | /api/profile/avatar | rasm yuklash (`avatar`) |
| GET | /api/profile/avatar | rasmni olish |
| POST | /api/files | fayllar yuklash (`files`) |
| GET | /api/files | ro'yxat |
| GET | /api/files/:id | yuklab olish |
| DELETE | /api/files/:id | o'chirish |
