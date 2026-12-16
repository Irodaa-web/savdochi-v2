"use client";
import { useEffect, useRef, useState } from "react";

const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

function formatSize(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function fileIcon(name = "") {
  const ext = name.split(".").pop().toLowerCase();
  if (["pdf"].includes(ext)) return "📕";
  if (["doc", "docx", "txt", "rtf"].includes(ext)) return "📄";
  if (["ppt", "pptx"].includes(ext)) return "📊";
  if (["xls", "xlsx", "csv"].includes(ext)) return "📗";
  if (["png", "jpg", "jpeg", "gif", "svg", "webp"].includes(ext)) return "🖼️";
  if (["zip", "rar", "7z"].includes(ext)) return "🗜️";
  if (["mp3", "wav"].includes(ext)) return "🎵";
  if (["mp4", "mov", "avi"].includes(ext)) return "🎬";
  return "📁";
}

export default function Home() {
  const avatarInput = useRef(null);
  const filesInput = useRef(null);

  const [avatarUrl, setAvatarUrl] = useState(null);
  const [avatarLoading, setAvatarLoading] = useState(false);

  const [selected, setSelected] = useState([]);
  const [dragOver, setDragOver] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState([]);
  const [message, setMessage] = useState(null); // { type: 'ok' | 'err', text }

  // Boshlang'ich ma'lumotlar
  useEffect(() => {
    loadProfile();
    loadFiles();
  }, []);

  async function loadProfile() {
    try {
      const res = await fetch(`${API}/api/profile`);
      const data = await res.json();
      if (data.hasAvatar) setAvatarUrl(`${API}/api/profile/avatar?t=${Date.parse(data.updatedAt)}`);
    } catch {
      flash("err", "Backend ishlamayapti (http://localhost:5000)");
    }
  }

  async function loadFiles() {
    try {
      const res = await fetch(`${API}/api/files`);
      setFiles(await res.json());
    } catch {}
  }

  function flash(type, text) {
    setMessage({ type, text });
    setTimeout(() => setMessage(null), 3500);
  }

  // ---------- PROFIL RASMI ----------
  async function onAvatarChange(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return flash("err", "Faqat rasm tanlang!");

    const form = new FormData();
    form.append("avatar", file); // multer: uploadAvatar.single("avatar")
    setAvatarLoading(true);
    try {
      const res = await fetch(`${API}/api/profile/avatar`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      setAvatarUrl(`${API}/api/profile/avatar?t=${Date.now()}`);
      flash("ok", data.message);
    } catch (err) {
      flash("err", err.message);
    } finally {
      setAvatarLoading(false);
    }
  }

  // ---------- FAYLLAR ----------
  function addFiles(list) {
    setSelected((prev) => [...prev, ...Array.from(list)].slice(0, 10));
  }

  async function uploadAll() {
    if (selected.length === 0) return flash("err", "Avval fayl tanlang");
    const form = new FormData();
    selected.forEach((f) => form.append("files", f)); // multer: uploadFiles.array("files")
    setUploading(true);
    try {
      const res = await fetch(`${API}/api/files`, { method: "POST", body: form });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message);
      flash("ok", data.message);
      setSelected([]);
      loadFiles();
    } catch (err) {
      flash("err", err.message);
    } finally {
      setUploading(false);
    }
  }

  async function removeFile(id) {
    await fetch(`${API}/api/files/${id}`, { method: "DELETE" });
    setFiles((prev) => prev.filter((f) => f._id !== id));
  }

  return (
    <main className="page">
      <section className="card">
        {/* PROFIL */}
        <div className="profile">
          <button
            className="avatar"
            onClick={() => avatarInput.current.click()}
            title="Profil rasmini o'zgartirish"
          >
            {avatarUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={avatarUrl} alt="Profil rasmi" />
            ) : (
              <span className="avatar-placeholder">👤</span>
            )}
            <span className="avatar-overlay">{avatarLoading ? "..." : "📷"}</span>
          </button>
          <input ref={avatarInput} type="file" accept="image/*" hidden onChange={onAvatarChange} />
          <h1>Mening profilim</h1>
          <p className="muted">Rasmga bosing — faqat rasm (JPG, PNG, WEBP, SVG)</p>
        </div>

        {/* FAYL INPUT */}
        <div
          className={`dropzone ${dragOver ? "active" : ""}`}
          onClick={() => filesInput.current.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); addFiles(e.dataTransfer.files); }}
        >
          <div className="drop-icon">☁️</div>
          <p className="drop-title">Fayl tanlash uchun bosing yoki shu yerga tashlang</p>
          <p className="muted">PDF, SVG, PPTX, DOCX, XLSX, ZIP va boshqalar · 15MB gacha · 10 tagacha</p>
          <input
            ref={filesInput}
            type="file"
            multiple
            hidden
            onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }}
          />
        </div>

        {selected.length > 0 && (
          <div className="selected">
            {selected.map((f, i) => (
              <div className="row" key={i}>
                <span className="icon">{fileIcon(f.name)}</span>
                <span className="name">{f.name}</span>
                <span className="size">{formatSize(f.size)}</span>
                <button className="x" onClick={() => setSelected(selected.filter((_, j) => j !== i))}>✕</button>
              </div>
            ))}
            <button className="btn" onClick={uploadAll} disabled={uploading}>
              {uploading ? "Yuklanmoqda..." : `MongoDB ga yuborish (${selected.length})`}
            </button>
          </div>
        )}

        {message && <div className={`toast ${message.type}`}>{message.text}</div>}

        {/* SAQLANGAN FAYLLAR */}
        <h2>Saqlangan fayllar <span className="badge">{files.length}</span></h2>
        {files.length === 0 ? (
          <p className="muted center">Hali fayl yuklanmagan</p>
        ) : (
          <div className="list">
            {files.map((f) => (
              <div className="row" key={f._id}>
                <span className="icon">{fileIcon(f.originalName)}</span>
                <a className="name link" href={`${API}/api/files/${f._id}`}>{f.originalName}</a>
                <span className="size">{formatSize(f.size)}</span>
                <button className="x" onClick={() => removeFile(f._id)} title="O'chirish">🗑</button>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
