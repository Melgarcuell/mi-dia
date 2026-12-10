export const SCHEMA = 1;
export const META_SEMANAL = Object.freeze({ days: 5, tasks: 25 });
export const HORARIO_LLAMADAS = Object.freeze(['09:00', '20:30']);
export function ajustesIniciales() {
return {
bedtime: '21:30',
wake: '06:30',
school: { days: [1, 2, 3, 4, 5], start: '09:00', end: '15:00' },
blocks: { manana: ['06:30', '09:00'], escuela: ['09:00', '15:00'], tarde: ['15:00', '18:00'], noche: ['18:00', '21:30'] },
protectedWindows: [],
callWindow: [...HORARIO_LLAMADAS],
theme: 'auto',
palette: 'relieve',
largeText: false,
textSize: 'normal',
motion: 'auto',
sounds: false,
weeklyGoal: { ...META_SEMANAL },
areaColors: { escuela: 'azul', mdg: 'coral', estudios: 'verde', personal: 'sol' },
priorityOrder: [{ kind: 'llamada' }, { kind: 'edicion' }, { area: 'estudios' }, { kind: 'iep' }],
defaultDurations: { llamada: 10, edicion: 45, reunion: 60, entrega: 30, iep: 30, reporte: 30, estudio: 45, rutina: 15, otro: 15 },
voiceLang: 'es-MX',
baseUrl: '',
tutorialVisto: false,
};
}
export function estadisticasIniciales() {
return { streak: { current: 0, best: 0, lastDate: null }, daysCompleted: 0, durations: {} };
}
