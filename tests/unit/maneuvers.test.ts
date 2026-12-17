import { describe, expect, it } from "vitest";
import { maneuverText, spokenText, turnText } from "@/lib/maneuvers";
import { REGION_BOUNDS, UZBEKISTAN } from "@/lib/regionBounds";
import { REGION_CODES } from "@/lib/regions";

describe("yo'l ko'rsatish matnlari", () => {
  it("manevr va ko'cha", () => {
    expect(maneuverText("right", "Navoiy ko‘chasi", "uz")).toBe("Navoiy ko‘chasi tomon o‘ngga buriling");
    expect(maneuverText("left", "ул. Навои", "ru")).toBe("поверните налево на ул. Навои");
    expect(maneuverText("arrive", "Navoiy", "uz")).toBe("manzilga yetdingiz");
    expect(turnText("something new", "en")).toBe("go straight");
  });
  it("ovozli ko'rsatma masofa bilan", () => {
    expect(spokenText("right", "", 230, "uz")).toBe("250 metrdan keyin o‘ngga buriling");
    expect(spokenText("left", "", 20, "ru")).toBe("Поверните налево");
    expect(spokenText("arrive", "", 300, "en")).toBe("You have arrived");
  });
});

describe("viloyat chegaralari", () => {
  it("har bir viloyat bor va O'zbekiston ichida", () => {
    for (const code of REGION_CODES) {
      const b = REGION_BOUNDS[code];
      expect(b.s < b.n && b.w < b.e).toBe(true);
      expect(b.s >= UZBEKISTAN.s && b.n <= UZBEKISTAN.n && b.w >= UZBEKISTAN.w && b.e <= UZBEKISTAN.e).toBe(true);
    }
  });
});
