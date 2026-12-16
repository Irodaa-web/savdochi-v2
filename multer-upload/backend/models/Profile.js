const mongoose = require("mongoose");

// Profil rasmi (faqat rasm)
const profileSchema = new mongoose.Schema(
  {
    name: { type: String, default: "Foydalanuvchi" },
    avatar: {
      data: Buffer,
      mimeType: String,
      size: Number,
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Profile", profileSchema);
