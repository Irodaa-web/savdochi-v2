require("dotenv").config();
const express = require("express");
const cors = require("cors");
const mongoose = require("mongoose");
const multer = require("multer");
const File = require("./models/File");
const Profile = require("./models/Profile");

const app = express();
const PORT = process.env.PORT || 5000;
const MONGO_URI = process.env.MONGO_URI || "mongodb://127.0.0.1:27017/multer_demo";

app.use(cors({ origin: process.env.CLIENT_URL || "http://localhost:3000" }));
app.use(express.json());

// ---------- MULTER SOZLAMALARI ----------
// memoryStorage: fayl diskka emas, xotiraga (Buffer) tushadi, keyin MongoDB ga yozamiz
const storage = multer.memoryStorage();

// MongoDB hujjat limiti 16MB, shuning uchun 15MB cheklov
const MAX_SIZE = 15 * 1024 * 1024;

// 1) Profil uchun: faqat rasm
const uploadAvatar = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith("image/")) cb(null, true);
    else cb(new Error("Profilga faqat rasm yuklash mumkin!"));
  },
});

// 2) Oddiy fayllar uchun: barcha turlar qabul qilinadi
const uploadFiles = multer({ storage, limits: { fileSize: MAX_SIZE, files: 10 } });

// ---------- PROFIL ----------
async function getProfile() {
  let profile = await Profile.findOne();
  if (!profile) profile = await Profile.create({});
  return profile;
}

app.get("/api/profile", async (req, res) => {
  const p = await getProfile();
  res.json({
    name: p.name,
    hasAvatar: Boolean(p.avatar && p.avatar.data),
    updatedAt: p.updatedAt,
  });
});

app.get("/api/profile/avatar", async (req, res) => {
  const p = await getProfile();
  if (!p.avatar || !p.avatar.data) return res.status(404).json({ message: "Rasm yo'q" });
  res.set("Content-Type", p.avatar.mimeType);
  res.send(p.avatar.data);
});

app.post("/api/profile/avatar", uploadAvatar.single("avatar"), async (req, res) => {
  if (!req.file) return res.status(400).json({ message: "Rasm tanlanmagan" });
  const p = await getProfile();
  p.avatar = { data: req.file.buffer, mimeType: req.file.mimetype, size: req.file.size };
  await p.save();
  res.json({ message: "Profil rasmi yangilandi", updatedAt: p.updatedAt });
});

// ---------- FAYLLAR ----------
app.post("/api/files", uploadFiles.array("files", 10), async (req, res) => {
  if (!req.files || req.files.length === 0)
    return res.status(400).json({ message: "Fayl tanlanmagan" });

  const docs = await File.insertMany(
    req.files.map((f) => ({
      // multer 2 da nom latin1 bo'lib keladi -> utf8 ga o'giramiz (kirill/o'zbek nomlar uchun)
      originalName: Buffer.from(f.originalname, "latin1").toString("utf8"),
      mimeType: f.mimetype,
      size: f.size,
      data: f.buffer,
    }))
  );
  res.status(201).json({
    message: `${docs.length} ta fayl saqlandi`,
    files: docs.map(({ _id, originalName, mimeType, size, createdAt }) => ({
      _id, originalName, mimeType, size, createdAt,
    })),
  });
});

// Ro'yxat (data maydonisiz — tez ishlashi uchun)
app.get("/api/files", async (req, res) => {
  const files = await File.find().select("-data").sort({ createdAt: -1 });
  res.json(files);
});

// Yuklab olish
app.get("/api/files/:id", async (req, res) => {
  const file = await File.findById(req.params.id).catch(() => null);
  if (!file) return res.status(404).json({ message: "Fayl topilmadi" });
  res.set({
    "Content-Type": file.mimeType,
    "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(file.originalName)}`,
  });
  res.send(file.data);
});

app.delete("/api/files/:id", async (req, res) => {
  await File.findByIdAndDelete(req.params.id).catch(() => null);
  res.json({ message: "O'chirildi" });
});

// ---------- XATOLARNI USHLASH ----------
app.use((err, req, res, next) => {
  if (err instanceof multer.MulterError) {
    const msg = err.code === "LIMIT_FILE_SIZE" ? "Fayl hajmi juda katta" : err.message;
    return res.status(400).json({ message: msg });
  }
  res.status(400).json({ message: err.message || "Server xatosi" });
});

mongoose
  .connect(MONGO_URI)
  .then(() => {
    console.log("✅ MongoDB ulandi:", MONGO_URI);
    app.listen(PORT, () => console.log(`🚀 Server: http://localhost:${PORT}`));
  })
  .catch((e) => {
    console.error("❌ MongoDB ga ulanib bo'lmadi:", e.message);
    process.exit(1);
  });
