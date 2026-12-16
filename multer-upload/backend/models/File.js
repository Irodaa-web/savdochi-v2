const mongoose = require("mongoose");

// Har qanday turdagi fayl (pdf, svg, pptx, docx, zip ...) shu yerga saqlanadi
const fileSchema = new mongoose.Schema(
  {
    originalName: { type: String, required: true },
    mimeType: { type: String, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true }, // faylning o'zi (binary)
  },
  { timestamps: true }
);

module.exports = mongoose.model("File", fileSchema);
