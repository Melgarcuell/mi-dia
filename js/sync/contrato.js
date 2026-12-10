export const CONTRATO_CLAUDE = `Mis tareas de Mi Día están en mi Google Calendar, en el calendario "Mi Día". Cada evento es una tarea, salvo los avisos (abajo).
- Evento con hora = compromiso fijo. Evento de todo el día = tarea flexible de ese día (la hora sugerida va en "hora:").
- El título del evento es el título de la tarea. La descripción empieza con "mi-dia: v1" y luego líneas "clave: valor":
  id (no lo cambies), area (escuela, mdg, estudios, personal), tipo (llamada, edicion, reunion, entrega, iep, reporte, estudio, rutina, otro),
  min (minutos), hora (HH:MM, solo flexibles), vence (AAAA-MM-DD), prioridad (1–9), repite (no lo cambies), estado (pendiente, hecha, saltada),
  "dia: sin dia" (no tiene día: el evento está en su fecha límite), importante (si / no), "pasos:" con líneas "[ ] …" / "[x] …", y al final "notas:" con texto libre.
- Lo importante tiene recordatorios (hasta 5: 7 días, 3 días, 1 día, 1 hora y 15 min antes). Lo fijo los lleva en su evento.
  Lo que no tiene hora (una fecha límite, o algo flexible de un día) avisa desde la hora de avisos del día (7:30 si no la cambio):
  para eso la app crea eventos de aviso ("Vence vie 20: …", "Vie 20: …", "Escuela: IEP"), cuya descripción empieza con "mi-dia: aviso".
  Los avisos no son tareas: no los leas como tareas, no los cambies ni los copies. Si marcas una tarea como hecha o le cambias
  la fecha, puedes borrar su aviso. Si borras un aviso de algo que sigue pendiente, la app lo vuelve a crear; para quitar avisos, quita la estrella en la app o marca la tarea hecha.
- Para leer: lista los eventos de hoy y de los 7 días anteriores, y pide todas las páginas. Lo que no dice "estado: hecha" o "saltada" sigue pendiente.
- Lo que no ves ahí: Escuela (si no la subo; de ella solo hay avisos sin nombres), tareas sin fecha, y de lo que se repite solo la próxima vez.
- Para cambiar algo: relee el evento justo antes de editarlo y cambia solo las líneas que quieres; deja las demás como están.
  No escribas "estado:" salvo para marcar hecha ("estado: hecha") o reabrir ("estado: reabierta"). Una línea sin clave se agrega a las notas.
- Para crear una tarea: crea un evento en "Mi Día" (de todo el día si es flexible, con hora si es fija). Puedes poner solo el título, o también area:, tipo:, min: y lo demás. No pongas "id:" ni "mi-dia:": la app los agrega.
- No crees eventos que se repiten: en una tarea nueva escribe "repite: diaria" o "repite: semanal lun mie" (días: lun mar mie jue vie sab dom).
- Para quitar una tarea: borra el evento. Si yo la cambié en el teléfono mientras tanto, volverá con una nota.
- Para quitar una tarea que se repite, solo esa vez: borra el evento. Para quitarla del todo: pídelo en la app.
- No escribas en mis otros calendarios.`;
