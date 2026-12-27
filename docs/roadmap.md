# Hoja de ruta de COCO

## MVP

- Perfiles configurables, con franja de edad orientativa y nivel independiente.
- Aventuras predefinidas, recompensas y persistencia.
- Narración opcional, panel parental y acceso mediante Entra ID y Easy Auth.

## Foco y concentración

- Presentar un solo reto cada vez, con instrucciones breves y una salida clara.
- Reducir la navegación y los estímulos visuales durante la actividad.
- Evitar cronómetros, sonidos automáticos y penalizaciones por tardar.
- Ofrecer pausas voluntarias y mantener el progreso al salir.
- Aplicar estos criterios a las futuras aventuras generadas y evaluarlos con
  las personas adultas y las jugadoras, sin prometer efectos clínicos.

## Generación de aventuras a partir de tareas

Después del MVP, permitir que una persona adulta:

1. Suba una imagen de una actividad escolar desde el panel parental.
2. Revise y corrija el contenido reconocido antes de enviarlo a generación.
3. Seleccione el perfil y confirme la materia y el nivel educativo.
4. Revise la aventura generada antes de publicarla en ese perfil.
5. Consulte y gestione las aventuras guardadas y su progreso.

La IA generará una aventura nueva, no una copia literal obligatoria de la tarea.
Las actividades se validarán por esquema, seguridad y, cuando corresponda,
mediante comprobaciones deterministas. Si falla la extracción o la generación,
se conservará un flujo de recuperación sin publicar contenido incompleto.

El diseño deberá contemplar consentimiento, límites de tamaño y formato,
aislamiento por perfil, borrado y una retención mínima de las imágenes.
Se solicitará evitar o retirar nombres y otros datos personales de la imagen
antes de procesarla; no se incluirán imágenes reales en el repositorio ni en
los conjuntos de pruebas.

## Fases posteriores

- Aprendizaje adaptativo y nuevos contenidos generados.
- Conversación de voz y pronunciación.
- Ciencias, geografía, lógica y panel parental ampliado.
