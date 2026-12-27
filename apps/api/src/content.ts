import { activitySchema, type Activity, type PublicActivity } from "@coco/contracts";
import { routeAdventures } from "./route-adventures.js";

type Adventure = {
  id: string;
  world: string;
  title: string;
  description: string;
  activities: Activity[];
  route?: { icon: string; color: string; stops: { name: string; icon: string; story: string }[] };
};

const definitions: Adventure[] = [
  {
    id: "bosque",
    world: "adventure",
    title: "El bosque misterioso",
    description: "Sigue las pistas con Coco y descubre el tesoro escondido.",
    activities: [
      { id: "bosque-1", type: "math_visual", subject: "mathematics", prompt: "Coco encuentra 3 manzanas y después 2 más. ¿Cuántas tiene?", visual: ["🍎", "🍎", "🍎", "➕", "🍎", "🍎"], options: ["4", "5", "6"], answer: "5", hint: "Cuenta todas las manzanas una a una.", explanation: "Tres y dos son cinco manzanas." },
      { id: "bosque-2", type: "multiple_choice", subject: "reading", prompt: "La pista dice: «El tesoro está junto al árbol». ¿Dónde buscamos?", options: ["Junto al árbol", "En el cielo", "Bajo el agua"], answer: "Junto al árbol", hint: "Busca la palabra que nombra una planta grande.", explanation: "La pista nos lleva junto al árbol." },
      { id: "bosque-3", type: "multiple_choice", subject: "english", prompt: "What color is the apple?", visual: ["🍎"], options: ["Red", "Blue", "Green"], answer: "Red", hint: "Red significa rojo.", explanation: "The apple is red. ¡La manzana es roja!" },
    ],
  },
  {
    id: "tesoro-numeros",
    world: "mathematics",
    title: "El tesoro de los números",
    description: "Cuenta las frutas y abre la puerta del tesoro.",
    activities: [
      { id: "mat-1", type: "math_visual", subject: "mathematics", prompt: "¿Cuántos plátanos hay?", visual: ["🍌", "🍌", "🍌", "🍌"], options: ["3", "4", "5"], answer: "4", hint: "Señala cada plátano mientras cuentas.", explanation: "Hay cuatro plátanos." },
      { id: "mat-2", type: "math_visual", subject: "mathematics", prompt: "Hay 5 estrellas y regalamos 2. ¿Cuántas quedan?", visual: ["⭐", "⭐", "⭐", "⭐", "⭐", "➖", "⭐", "⭐"], options: ["2", "3", "4"], answer: "3", hint: "Aparta dos estrellas y cuenta las restantes.", explanation: "Cinco menos dos son tres." },
    ],
  },
  {
    id: "pistas-palabras",
    world: "reading",
    title: "Las pistas de las palabras",
    description: "Lee y ordena las pistas para encontrar a Coco.",
    activities: [
      { id: "read-1", type: "multiple_choice", subject: "reading", prompt: "¿Qué palabra empieza por la misma letra que «luna»?", options: ["lago", "sol", "nube"], answer: "lago", hint: "Escucha el primer sonido de luna.", explanation: "Luna y lago empiezan por la letra L." },
      { id: "read-2", type: "ordering", subject: "reading", prompt: "Ordena la frase tocando las palabras.", options: ["juega", "Coco", "feliz"], answer: ["Coco", "juega", "feliz"], hint: "Empieza por el nombre del personaje.", explanation: "La frase es: Coco juega feliz." },
    ],
  },
  {
    id: "colores-ingles",
    world: "english",
    title: "La isla de los colores",
    description: "Aprende palabras en inglés explorando la isla.",
    activities: [
      { id: "eng-1", type: "multiple_choice", subject: "english", prompt: "What color is the sun?", visual: ["☀️"], options: ["Yellow", "Purple", "Blue"], answer: "Yellow", hint: "Yellow significa amarillo.", explanation: "The sun is yellow." },
      { id: "eng-2", type: "multiple_choice", subject: "english", prompt: "Which animal is a cat?", visual: ["🐱", "🐶", "🐟"], options: ["🐱", "🐶", "🐟"], answer: "🐱", hint: "Un cat dice «miau».", explanation: "Cat significa gato." },
    ],
  },
];

for (const adventure of definitions) {
  for (const activity of adventure.activities) activitySchema.parse(activity);
}

export const adventures: Adventure[] = [...definitions, ...routeAdventures];
const levelVariants: Record<string, [Partial<Activity>, Partial<Activity>]> = {
  "bosque-1": [
    { prompt: "Coco encuentra 7 manzanas y después 5 más. ¿Cuántas tiene?", visual: ["🍎", "🍎", "🍎", "🍎", "🍎", "🍎", "🍎", "➕", "🍎", "🍎", "🍎", "🍎", "🍎"], options: ["11", "12", "13"], answer: "12", hint: "Empieza en siete y cuenta cinco más.", explanation: "Siete más cinco son doce." },
    { prompt: "Coco recoge 4 cestas con 3 manzanas en cada una. ¿Cuántas manzanas hay?", visual: ["🧺", "🧺", "🧺", "🧺"], options: ["7", "12", "16"], answer: "12", hint: "Suma tres cuatro veces.", explanation: "Cuatro grupos de tres son doce." },
  ],
  "bosque-2": [
    { prompt: "«El tesoro no está bajo el puente, sino junto al árbol». ¿Dónde está?", options: ["Junto al árbol", "Bajo el puente", "En el río"], answer: "Junto al árbol", hint: "Fíjate en lo que dice después de «sino».", explanation: "La pista dice que está junto al árbol." },
    { prompt: "Coco siguió huellas hasta el río. Después cruzó el puente y halló el tesoro junto al árbol. ¿Qué hizo antes de hallar el tesoro?", options: ["Cruzó el puente", "Voló al espacio", "Entró en una cueva"], answer: "Cruzó el puente", hint: "Busca la acción que ocurrió después de llegar al río.", explanation: "Coco cruzó el puente antes de encontrar el tesoro." },
  ],
  "bosque-3": [
    { prompt: "What color are the leaves?", visual: ["🍃"], options: ["Green", "Red", "Purple"], answer: "Green", hint: "Green significa verde.", explanation: "The leaves are green." },
    { prompt: "Coco has two red apples and one green apple. How many apples?", visual: ["🍎", "🍎", "🍏"], options: ["One", "Three", "Five"], answer: "Three", hint: "Count all the apples: one, two...", explanation: "There are three apples." },
  ],
  "mat-1": [
    { prompt: "¿Cuántos plátanos hay en dos grupos de cinco?", visual: ["🍌", "🍌", "🍌", "🍌", "🍌", "➕", "🍌", "🍌", "🍌", "🍌", "🍌"], options: ["8", "10", "12"], answer: "10", hint: "Cinco y otros cinco.", explanation: "Dos grupos de cinco son diez." },
    { prompt: "¿Cuánto es 6 × 3?", visual: ["🧺", "🧺", "🧺", "🧺", "🧺", "🧺"], options: ["9", "18", "24"], answer: "18", hint: "Suma tres seis veces.", explanation: "Seis grupos de tres son dieciocho." },
  ],
  "mat-2": [
    { prompt: "Coco tiene 12 estrellas y regala 4. ¿Cuántas quedan?", visual: ["⭐", "1️⃣", "2️⃣", "➖", "4️⃣"], options: ["7", "8", "9"], answer: "8", hint: "Cuenta hacia atrás cuatro veces desde doce.", explanation: "Doce menos cuatro son ocho." },
    { prompt: "Coco reparte 18 estrellas por igual entre 3 amigas. ¿Cuántas recibe cada una?", visual: ["⭐", "1️⃣", "8️⃣", "➗", "3️⃣"], options: ["5", "6", "9"], answer: "6", hint: "¿Qué número sumado tres veces da dieciocho?", explanation: "Dieciocho repartido entre tres es seis." },
  ],
  "read-1": [
    { prompt: "¿Qué palabra tiene dos sílabas?", options: ["casa", "sol", "mar"], answer: "casa", hint: "Da una palmada por cada golpe de voz: ca-sa.", explanation: "Casa tiene dos sílabas: ca-sa." },
    { prompt: "¿Cuál de estas palabras es un sinónimo de «contento»?", options: ["alegre", "oscuro", "lejano"], answer: "alegre", hint: "Busca otra manera de decir que alguien está feliz.", explanation: "Alegre y contento tienen significados parecidos." },
  ],
  "read-2": [
    { prompt: "Ordena la frase tocando las palabras.", options: ["libro", "lee", "un", "Coco"], answer: ["Coco", "lee", "un", "libro"], hint: "Empieza por quien realiza la acción.", explanation: "La frase es: Coco lee un libro." },
    { prompt: "Ordena la frase tocando las palabras.", options: ["una", "descubre", "Coco", "pista", "misteriosa"], answer: ["Coco", "descubre", "una", "pista", "misteriosa"], hint: "Primero va el nombre y después lo que hace.", explanation: "Coco descubre una pista misteriosa." },
  ],
  "eng-1": [
    { prompt: "What color is the ocean?", visual: ["🌊"], options: ["Blue", "Yellow", "Red"], answer: "Blue", hint: "Blue significa azul.", explanation: "The ocean is blue." },
    { prompt: "Which sentence means «el sol es amarillo»?", visual: ["☀️"], options: ["The sun is yellow", "The sun is blue", "The moon is yellow"], answer: "The sun is yellow", hint: "Sun es sol y yellow es amarillo.", explanation: "The sun is yellow." },
  ],
  "eng-2": [
    { prompt: "Which animal can swim?", visual: ["🐟", "🐱", "🐶"], options: ["Fish", "Cat", "Dog"], answer: "Fish", hint: "Fish significa pez.", explanation: "A fish can swim." },
    { prompt: "Coco says: «Good morning!» What can you answer?", options: ["Good morning!", "Good night!", "Goodbye!"], answer: "Good morning!", hint: "Responde con el mismo saludo.", explanation: "Good morning means buenos días." },
  ],
};

export function activitiesForLevel(adventureId: string, level: number): Activity[] {
  const adventure = adventures.find((item) => item.id === adventureId);
  if (!adventure) return [];
  return adventure.activities.map((activity) => activitySchema.parse({
    ...activity,
    ...(adventure.route
      ? { options: level === 1 ? activity.options.filter((option) => option === activity.answer || option === activity.options.find((item) => item !== activity.answer)) : level === 3 ? [...activity.options, "No se puede saber"] : activity.options }
      : level > 1 ? levelVariants[activity.id]?.[level - 2] : {}),
  }));
}

for (const adventure of adventures) {
  for (const level of [1, 2, 3]) activitiesForLevel(adventure.id, level);
}
export const worlds = [
  { id: "mathematics", title: "Matemáticas", icon: "🔢", color: "peach", description: "Números y tesoros" },
  { id: "reading", title: "Lectura", icon: "📚", color: "mint", description: "Palabras y cuentos" },
  { id: "english", title: "Inglés", icon: "🌈", color: "blue", description: "Words and colors" },
  { id: "science", title: "Naturaleza", icon: "🌱", color: "mint", description: "Animales, plantas y descubrimientos" },
];

export function publicActivity(activity: Activity): PublicActivity {
  const { answer: _answer, explanation: _explanation, ...safe } = activity;
  return safe;
}

export function isCorrect(activity: Activity, answer: string | string[]): boolean {
  return JSON.stringify(activity.answer) === JSON.stringify(answer);
}
