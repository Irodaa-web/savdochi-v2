import "./globals.css";

export const metadata = {
  title: "Multer Upload",
  description: "Next.js + Express + Multer + MongoDB",
};

export default function RootLayout({ children }) {
  return (
    <html lang="uz">
      <body>{children}</body>
    </html>
  );
}
