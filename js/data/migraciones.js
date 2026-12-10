export const MIGRACIONES = [
];
export function migrar(data, desde, hasta) {
let d = data;
for (const m of MIGRACIONES) if (m.to > desde && m.to <= hasta) d = m.run(d);
return d;
}
