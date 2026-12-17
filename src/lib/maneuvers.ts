/**
 * Yo'l ko'rsatish matnlari (Yandex manevr kodlari bo'yicha) — ekranda va ovozda. Uch tilda: o'zbek ovozi
 * qurilmada bo'lmasa, ovoz rus tilida aytiladi.
 */
export type ManeuverLang = "uz" | "ru" | "en";

const TURN: Record<ManeuverLang, Record<string, string>> = {
  uz: {
    left: "chapga buriling",
    right: "o‘ngga buriling",
    "slight left": "biroz chapga buriling",
    "slight right": "biroz o‘ngga buriling",
    "hard left": "keskin chapga buriling",
    "hard right": "keskin o‘ngga buriling",
    uturn: "orqaga qayriling",
    "uturn left": "orqaga qayriling",
    "uturn right": "orqaga qayriling",
    straight: "to‘g‘riga yuring",
    none: "to‘g‘riga yuring",
    merge: "asosiy yo‘lga qo‘shiling",
    "exit left": "chapdagi chiqishga o‘ting",
    "exit right": "o‘ngdagi chiqishga o‘ting",
    roundabout: "aylanma yo‘lga kiring",
    "leave roundabout": "aylanma yo‘ldan chiqing",
    arrive: "manzilga yetdingiz",
  },
  ru: {
    left: "поверните налево",
    right: "поверните направо",
    "slight left": "плавно поверните налево",
    "slight right": "плавно поверните направо",
    "hard left": "резко поверните налево",
    "hard right": "резко поверните направо",
    uturn: "развернитесь",
    "uturn left": "развернитесь",
    "uturn right": "развернитесь",
    straight: "двигайтесь прямо",
    none: "двигайтесь прямо",
    merge: "выезжайте на основную дорогу",
    "exit left": "съезжайте левее",
    "exit right": "съезжайте правее",
    roundabout: "въезжайте на круговое движение",
    "leave roundabout": "съезжайте с кругового движения",
    arrive: "вы прибыли",
  },
  en: {
    left: "turn left",
    right: "turn right",
    "slight left": "keep left",
    "slight right": "keep right",
    "hard left": "turn sharp left",
    "hard right": "turn sharp right",
    uturn: "make a U-turn",
    "uturn left": "make a U-turn",
    "uturn right": "make a U-turn",
    straight: "go straight",
    none: "go straight",
    merge: "merge onto the main road",
    "exit left": "take the exit on the left",
    "exit right": "take the exit on the right",
    roundabout: "enter the roundabout",
    "leave roundabout": "exit the roundabout",
    arrive: "you have arrived",
  },
};

const ONTO: Record<ManeuverLang, (turn: string, street: string) => string> = {
  uz: (turn, street) => `${street} tomon ${turn}`,
  ru: (turn, street) => `${turn} на ${street}`,
  en: (turn, street) => `${turn} onto ${street}`,
};

const IN: Record<ManeuverLang, (m: number) => string> = {
  uz: (m) => `${m} metrdan keyin`,
  ru: (m) => `через ${m} метров`,
  en: (m) => `in ${m} meters`,
};

/** Manevr nomi: ma'lum bo'lmagan kod — "to'g'riga". */
export function turnText(action: string, lang: ManeuverLang): string {
  const table = TURN[lang];
  return table[action] ?? table[action.replace(/^(slight|hard|exit) /, "")] ?? table.none!;
}

/** "Navoiy ko'chasi tomon o'ngga buriling" — ko'cha nomi bo'lsa. */
export function maneuverText(action: string, street: string, lang: ManeuverLang): string {
  const turn = turnText(action, lang);
  return street && action !== "arrive" && action !== "none" && action !== "straight" ? ONTO[lang](turn, street) : turn;
}

/** Ovozli ko'rsatma: "200 metrdan keyin o'ngga buriling" (50 metrga yaxlitlanadi). */
export function spokenText(action: string, street: string, metres: number, lang: ManeuverLang): string {
  const text = maneuverText(action, street, lang);
  if (metres < 40 || action === "arrive") return text.charAt(0).toUpperCase() + text.slice(1);
  const rounded = Math.max(50, Math.round(metres / 50) * 50);
  const lead = IN[lang](rounded);
  return `${lead.charAt(0).toUpperCase()}${lead.slice(1)} ${text}`;
}
