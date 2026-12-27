import type { Activity } from "@coco/contracts";

type Subject = Activity["subject"];
type Question = Omit<Activity, "id">;
type Stop = { name: string; icon: string; story: string };

function question(subject: Subject, prompt: string, answer: string, wrong: [string, string], hint: string, explanation: string, visual?: string[]): Question {
  return { type: subject === "mathematics" && visual ? "math_visual" : "multiple_choice", subject, prompt, options: [wrong[0], answer, wrong[1]], answer, hint, explanation, ...(visual ? { visual } : {}) };
}

function adventure(id: string, title: string, description: string, icon: string, color: string, stops: Stop[], subjects: Record<Subject, Question[]>, final: Question) {
  const order: Subject[] = ["mathematics", "reading", "english", "science"];
  const activities = Array.from({ length: 5 }, (_, round) => order.map((subject) => subjects[subject][round])).flat();
  return {
    id, title, description, world: id === "rio-luminoso" ? "science" : "adventure",
    route: { icon, color, stops },
    activities: [...activities, final].map((activity, index) => {
      const offset = index % activity.options.length;
      return { ...activity, id: `${id}-${index + 1}`, options: [...activity.options.slice(offset), ...activity.options.slice(0, offset)] };
    }),
  };
}

export const routeAdventures = [
  adventure("rio-luminoso", "El río luminoso", "Ayuda a los animales a devolver la luz al faro del valle.", "🏞️", "mint", [
    { name: "Villa Semilla", icon: "🏘️", story: "Los vecinos necesitan ayuda para comenzar el viaje." },
    { name: "Bosque Verde", icon: "🌳", story: "Sigue el camino entre los árboles." },
    { name: "Puente Azul", icon: "🌉", story: "Al otro lado del río hay nuevas pistas." },
    { name: "Monte Nube", icon: "⛰️", story: "Subimos despacio hasta la montaña." },
    { name: "Lago Espejo", icon: "🏞️", story: "Los animales nos esperan junto al agua." },
    { name: "Faro del valle", icon: "🌟", story: "¡Es hora del gran reto final!" },
  ], {
    mathematics: [
      question("mathematics", "Coco recoge 3 semillas y encuentra 2 más. ¿Cuántas tiene?", "5", ["4", "6"], "Cuenta todas las semillas.", "Tres y dos son cinco.", ["🌱", "🌱", "🌱", "➕", "🌱", "🌱"]),
      question("mathematics", "Hay 7 hojas y el viento se lleva 2. ¿Cuántas quedan?", "5", ["4", "6"], "Aparta dos hojas y cuenta las demás.", "Siete menos dos son cinco."),
      question("mathematics", "¿Qué número sigue? 2, 4, 6, ...", "8", ["7", "9"], "Cuenta de dos en dos.", "Después del seis viene el ocho."),
      question("mathematics", "En un nido hay 4 huevos y en otro hay 3. ¿Cuántos hay en total?", "7", ["6", "8"], "Cuenta desde cuatro tres veces más.", "Cuatro y tres son siete."),
      question("mathematics", "Coco tiene 10 piedras y usa 4 para un camino. ¿Cuántas le quedan?", "6", ["5", "7"], "Cuenta hacia atrás desde diez.", "Diez menos cuatro son seis."),
    ],
    reading: [
      question("reading", "La nota dice: «Busca el puente junto al río». ¿Qué buscamos?", "Un puente", ["Una nube", "Una estrella"], "Busca la palabra que nombra una construcción para cruzar.", "La nota nos pide buscar un puente."),
      question("reading", "¿Qué palabra empieza por la misma letra que «bosque»?", "barco", ["luna", "sol"], "Escucha el primer sonido de bosque.", "Bosque y barco empiezan por b."),
      question("reading", "Coco lee: «El pato nada en el lago». ¿Quién nada?", "El pato", ["El árbol", "La montaña"], "Busca el animal de la frase.", "El pato nada en el lago."),
      question("reading", "¿Qué palabra tiene dos sílabas?", "río", ["sol", "mar"], "Di despacio rí-o y cuenta los golpes de voz.", "Río tiene dos sílabas: rí-o."),
      question("reading", "«Primero cruzamos el puente y después subimos al monte». ¿Qué hacemos primero?", "Cruzar el puente", ["Subir al monte", "Dormir"], "Busca la palabra «primero».", "Primero cruzamos el puente."),
    ],
    english: [
      question("english", "What color is the leaf?", "Green", ["Red", "Blue"], "Green significa verde.", "The leaf is green: la hoja es verde.", ["🍃"]),
      question("english", "Which animal is a bird?", "🐦", ["🐟", "🐢"], "Bird significa pájaro.", "A bird es un pájaro.", ["🐦", "🐟", "🐢"]),
      question("english", "How many ducks? One, two, ...", "Three", ["Four", "Five"], "Cuenta: one, two, three.", "Three significa tres.", ["🦆", "🦆", "🦆"]),
      question("english", "What color is the water in this picture?", "Blue", ["Yellow", "Red"], "Blue significa azul.", "Blue significa azul.", ["💧"]),
      question("english", "Coco saluda: «Hello!». ¿Qué puedes responder?", "Hello!", ["Goodbye!", "Good night!"], "Puedes devolver el mismo saludo.", "Hello significa hola."),
    ],
    science: [
      question("science", "¿Qué necesita una planta para crecer?", "Agua y luz", ["Piedras de caramelo", "Una pantalla"], "Piensa en lo que recibe una planta cuando la cuidamos.", "Las plantas necesitan agua y luz."),
      question("science", "¿Dónde vive normalmente un pez?", "En el agua", ["En un nido", "En el cielo"], "Un pez nada.", "Los peces viven en el agua."),
      question("science", "¿Qué parte de la planta suele estar bajo la tierra?", "La raíz", ["La flor", "La hoja"], "Ayuda a la planta a sujetarse y absorber agua.", "La raíz suele crecer bajo la tierra."),
      question("science", "¿Qué animal tiene plumas?", "El pájaro", ["El pez", "La rana"], "Busca el animal que suele volar.", "Los pájaros tienen plumas."),
      question("science", "¿Cómo podemos cuidar el río?", "No tirar basura", ["Tirar plásticos", "Dejar latas en el agua"], "El agua limpia ayuda a plantas y animales.", "No tirar basura ayuda a cuidar el río."),
    ],
  }, question("mathematics", "¡Reto final! Hay 6 luces en el faro y encendemos 3 más. ¿Cuántas brillan?", "9", ["8", "10"], "Cuenta tres luces más desde seis.", "Seis más tres son nueve.", ["💡", "💡", "💡", "💡", "💡", "💡", "➕", "💡", "💡", "💡"])),

  adventure("isla-vientos", "La isla de los vientos", "Cruza ciudades y playas para recuperar la cometa de las estrellas.", "🏝️", "blue", [
    { name: "Ciudad Brisa", icon: "🏘️", story: "La cometa ha salido volando de la ciudad." },
    { name: "Puerto Azul", icon: "⛵", story: "El barco nos lleva hasta la isla." },
    { name: "Playa Dorada", icon: "🏖️", story: "Buscamos huellas en la arena." },
    { name: "Montaña Viento", icon: "⛰️", story: "Desde lo alto vemos todo el camino." },
    { name: "Jardín Nube", icon: "🌼", story: "Una última pista se esconde entre las flores." },
    { name: "Torre del viento", icon: "🪁", story: "¡Llegamos al gran reto final!" },
  ], {
    mathematics: [
      question("mathematics", "En el puerto hay 4 barcos y llegan 2 más. ¿Cuántos hay?", "6", ["5", "7"], "Cuenta dos más desde cuatro.", "Cuatro y dos son seis.", ["⛵", "⛵", "⛵", "⛵", "➕", "⛵", "⛵"]),
      question("mathematics", "Coco encuentra 8 conchas y regala 3. ¿Cuántas quedan?", "5", ["4", "6"], "Cuenta hacia atrás tres pasos desde ocho.", "Ocho menos tres son cinco."),
      question("mathematics", "¿Qué número falta? 5, 6, __, 8", "7", ["4", "9"], "Cuenta desde cinco.", "Entre seis y ocho está siete."),
      question("mathematics", "¿Cuál es mayor?", "9", ["6", "4"], "Cuenta hasta cada número.", "Nueve es mayor que seis y cuatro."),
      question("mathematics", "Hay 3 cometas rojas y 3 azules. ¿Cuántas hay?", "6", ["5", "7"], "Suma los dos grupos de tres.", "Tres y tres son seis."),
    ],
    reading: [
      question("reading", "«La cometa vuela sobre la playa». ¿Qué vuela?", "La cometa", ["El barco", "La casa"], "Busca el objeto que puede volar con viento.", "La cometa vuela sobre la playa."),
      question("reading", "¿Qué palabra empieza por «p»?", "playa", ["isla", "barco"], "Busca la primera letra de playa.", "Playa empieza por p."),
      question("reading", "¿Qué palabra rima con «sol»?", "caracol", ["nube", "barco"], "Escucha cómo terminan las palabras.", "Sol y caracol terminan con el mismo sonido."),
      question("reading", "«La pista está debajo de la piedra». ¿Dónde miramos?", "Debajo de la piedra", ["Sobre la nube", "Dentro del barco"], "Busca la palabra «debajo».", "La pista está debajo de la piedra."),
      question("reading", "Coco primero encuentra un mapa y luego llega a la torre. ¿Qué encuentra primero?", "Un mapa", ["Una torre", "Una cometa"], "Busca lo que ocurre primero.", "Primero encuentra un mapa."),
    ],
    english: [
      question("english", "What color is the sun?", "Yellow", ["Green", "Blue"], "Yellow significa amarillo.", "The sun is yellow.", ["☀️"]),
      question("english", "Which one is a boat?", "⛵", ["🌳", "⭐"], "Boat significa barco.", "A boat es un barco.", ["⛵", "🌳", "⭐"]),
      question("english", "How many shells?", "Two", ["One", "Four"], "Cuenta: one, two.", "Two significa dos.", ["🐚", "🐚"]),
      question("english", "What color is this kite?", "Red", ["Blue", "Green"], "Red significa rojo.", "Red significa rojo.", ["🔴", "🪁"]),
      question("english", "¿Qué significa «thank you»?", "Gracias", ["Adiós", "Por favor"], "Lo dices cuando alguien te ayuda.", "Thank you significa gracias."),
    ],
    science: [
      question("science", "¿Qué mueve una cometa en el cielo?", "El viento", ["Una piedra", "La arena"], "Es aire en movimiento.", "El viento puede mover una cometa."),
      question("science", "¿De dónde viene la luz durante el día?", "Del Sol", ["De la Luna", "Del mar"], "Es la estrella que vemos de día.", "La luz del día viene del Sol."),
      question("science", "¿Qué podemos hacer para protegernos del sol?", "Usar sombrero y sombra", ["Mirar fijamente al Sol", "Quitarnos el sombrero"], "Un sombrero y la sombra ayudan a protegernos.", "El sombrero y la sombra ayudan a protegernos del sol."),
      question("science", "¿Qué animal puede vivir en el mar?", "El pulpo", ["La ardilla", "La mariposa"], "Tiene ocho brazos.", "El pulpo vive en el mar."),
      question("science", "¿Qué ocurre con la ropa mojada cuando se seca?", "Parte del agua pasa al aire", ["El agua se convierte en tela", "Aparece más agua"], "El agua se evapora poco a poco.", "Al secarse, parte del agua se evapora."),
    ],
  }, question("reading", "¡Reto final! La nota dice: «La cometa está en la torre, no en la playa». ¿Dónde está?", "En la torre", ["En la playa", "En el barco"], "Busca el lugar que aparece después de «está en».", "La nota dice que la cometa está en la torre.")),

  adventure("montana-arcoiris", "La montaña arcoíris", "Recorre el valle para reunir los colores de una gran fiesta.", "🌈", "peach", [
    { name: "Villa Colores", icon: "🏘️", story: "En la plaza preparan una fiesta especial." },
    { name: "Pradera Flores", icon: "🌼", story: "Las flores nos enseñan el primer camino." },
    { name: "Ciudad de las Nubes", icon: "🏙️", story: "Seguimos las pistas por la ciudad." },
    { name: "Paso del Arco", icon: "🌉", story: "Cruzamos el puente hacia la montaña." },
    { name: "Monte Arcoíris", icon: "⛰️", story: "Ya casi hemos reunido todos los colores." },
    { name: "Fiesta de las estrellas", icon: "🎉", story: "¡Nos espera el gran reto final!" },
  ], {
    mathematics: [
      question("mathematics", "Hay 2 globos rojos y 4 amarillos. ¿Cuántos globos hay?", "6", ["5", "7"], "Cuenta los dos grupos.", "Dos y cuatro son seis.", ["🎈", "🎈", "➕", "🎈", "🎈", "🎈", "🎈"]),
      question("mathematics", "Coco prepara 9 flores y entrega 2. ¿Cuántas quedan?", "7", ["6", "8"], "Cuenta dos pasos hacia atrás desde nueve.", "Nueve menos dos son siete."),
      question("mathematics", "Completa la serie: 1, 3, 5, ...", "7", ["6", "8"], "Cuenta saltando un número cada vez.", "Después de uno, tres y cinco viene siete."),
      question("mathematics", "Una mesa tiene 4 esquinas. ¿Qué forma puede tener?", "Cuadrado", ["Círculo", "Triángulo"], "Busca la figura que tiene cuatro esquinas.", "Un cuadrado tiene cuatro esquinas."),
      question("mathematics", "Hay 5 estrellas en una caja y 5 en otra. ¿Cuántas hay?", "10", ["9", "11"], "Cinco y otros cinco.", "Cinco más cinco son diez."),
    ],
    reading: [
      question("reading", "«La fiesta empieza en la plaza». ¿Dónde empieza?", "En la plaza", ["En el mar", "En el bosque"], "Busca el lugar después de «en».", "La fiesta empieza en la plaza."),
      question("reading", "¿Qué palabra empieza por la misma letra que «montaña»?", "mapa", ["flor", "nube"], "Escucha el primer sonido de montaña.", "Montaña y mapa empiezan por m."),
      question("reading", "¿Cuántas sílabas tiene «casa»?", "Dos", ["Una", "Cuatro"], "Da una palmada por cada parte: ca-sa.", "Casa tiene dos sílabas."),
      question("reading", "«Coco cruza el puente y después sube al monte». ¿Qué hace después de cruzar?", "Sube al monte", ["Cruza el puente", "Nada en el mar"], "Busca lo que ocurre después.", "Después de cruzar, Coco sube al monte."),
      question("reading", "¿Qué palabra significa lo contrario de «grande»?", "Pequeño", ["Enorme", "Alto"], "Piensa en algo de poco tamaño.", "Pequeño es lo contrario de grande."),
    ],
    english: [
      question("english", "What color is the grass?", "Green", ["Blue", "Red"], "Green significa verde.", "The grass is green.", ["🌿"]),
      question("english", "Which one is a flower?", "🌼", ["🐟", "🚗"], "Flower significa flor.", "A flower es una flor.", ["🌼", "🐟", "🚗"]),
      question("english", "How many stars?", "Four", ["Two", "Five"], "Cuenta: one, two, three, four.", "Four significa cuatro.", ["⭐", "⭐", "⭐", "⭐"]),
      question("english", "What color is the heart?", "Purple", ["Yellow", "Green"], "Purple significa morado.", "Purple significa morado.", ["💜"]),
      question("english", "¿Qué significa «friend»?", "Amigo o amiga", ["Montaña", "Ventana"], "Coco puede jugar con un friend.", "Friend significa amigo o amiga."),
    ],
    science: [
      question("science", "¿Qué pueden hacer las abejas al visitar flores?", "Ayudar a transportar polen", ["Fabricar piedras", "Apagar el Sol"], "El polen puede viajar de una flor a otra.", "Las abejas pueden transportar polen entre flores."),
      question("science", "¿Qué parte del cuerpo usamos para escuchar?", "Los oídos", ["Las rodillas", "Los codos"], "Nos ayudan a oír sonidos.", "Escuchamos con los oídos."),
      question("science", "¿Qué necesita una semilla para empezar a crecer?", "Agua", ["Plástico", "Una pelota"], "Se la damos con una regadera.", "Las semillas necesitan agua para empezar a crecer."),
      question("science", "¿Qué puede aparecer cuando llueve y también brilla el Sol?", "Un arcoíris", ["Una sombra de noche", "Una estrella de papel"], "Tiene muchos colores en el cielo.", "Puede aparecer un arcoíris cuando hay lluvia y luz solar."),
      question("science", "¿Cómo podemos cuidar las flores de un parque?", "Observarlas sin arrancarlas", ["Pisarlas", "Tirar basura sobre ellas"], "Podemos mirarlas y dejar que sigan creciendo.", "Observarlas sin arrancarlas ayuda a cuidarlas."),
    ],
  }, question("mathematics", "¡Reto final! En la fiesta hay 4 globos y llegan otros 4. ¿Cuántos hay?", "8", ["7", "9"], "Suma cuatro y cuatro.", "Cuatro más cuatro son ocho.", ["🎈", "🎈", "🎈", "🎈", "➕", "🎈", "🎈", "🎈", "🎈"])),
];
