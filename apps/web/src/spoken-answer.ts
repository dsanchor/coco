import type { Activity } from "./api";

const numbers: Record<string, string> = {
  cero: "0", zero: "0", uno: "1", una: "1", one: "1", dos: "2", two: "2",
  tres: "3", three: "3", cuatro: "4", four: "4", cinco: "5", five: "5",
  seis: "6", six: "6", siete: "7", seven: "7", ocho: "8", eight: "8",
  nueve: "9", nine: "9", diez: "10", ten: "10", once: "11", eleven: "11",
  doce: "12", twelve: "12", trece: "13", catorce: "14", quince: "15",
  dieciseis: "16", diecisiete: "17", dieciocho: "18", diecinueve: "19", veinte: "20",
};

function normalize(text: string): string {
  const clean = text.toLocaleLowerCase("es").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\p{L}\p{N}\s]/gu, " ").trim().replace(/\s+/g, " ");
  return numbers[clean] ?? clean;
}

export function matchSpokenAnswer(text: string, activity: Activity): string | string[] | null {
  const words = normalize(text).replace(/^(?:creo que es|la respuesta es|respuesta|es|i think it is|the answer is|it is)\s+/, "");
  const normalized = numbers[words] ?? words;
  if (!normalized) return null;
  if (activity.type === "ordering") {
    const parts = normalized.split(" ");
    const options = activity.options.map(normalize);
    if (parts.length !== options.length || new Set(options).size !== options.length || options.some((option) => option.includes(" "))) return null;
    if (parts.some((part) => !options.includes(part)) || new Set(parts).size !== parts.length) return null;
    return parts.map((part) => activity.options[options.indexOf(part)]);
  }
  const matches = activity.options.filter((option) => normalize(option) === normalized);
  return matches.length === 1 ? matches[0] : null;
}
