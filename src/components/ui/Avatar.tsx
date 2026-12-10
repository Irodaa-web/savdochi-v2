import clsx from "clsx";
import { BrandImage, coverFor, initials } from "@/components/catalog/BrandImage";

const SIZES = { xs: "size-6 text-[10px]", sm: "size-8 text-[11px]", md: "size-10 text-[13px]", lg: "size-14 text-[16px]" } as const;
const RADIUS = { xs: "rounded-md", sm: "rounded-lg", md: "rounded-xl", lg: "rounded-2xl" } as const;
const PX = { xs: "24px", sm: "32px", md: "40px", lg: "56px" } as const;

/**
 * Hisob rasmi (kompaniya logotipi yoki do'kon rasmi). Rasm bo'lmasa — hisobning o'z rangidagi
 * gradient fonda bosh harflar (har hisob o'z rangida, kulrang doira emas). Hamma ro'yxatlarda bir xil.
 */
/** circle — yumaloq (yuqori paneldagi profil rasmi). */
export function Avatar({ name, src, size = "md", circle = false, className }: { name: string; src?: string | null; size?: keyof typeof SIZES; circle?: boolean; className?: string }) {
  return (
    <span
      aria-hidden
      className={clsx(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden font-bold text-white shadow-sm ring-1 ring-black/5",
        SIZES[size],
        circle ? "rounded-full" : RADIUS[size],
        !src && ["bg-gradient-to-br", coverFor(name)],
        className,
      )}
    >
      {src ? <BrandImage src={src} sizes={PX[size]} className="bg-white object-cover" /> : initials(name)}
    </span>
  );
}
