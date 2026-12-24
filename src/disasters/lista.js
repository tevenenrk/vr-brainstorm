import { Avalanche, Flood, Earthquake, Nuke, Tsunami, ForestFire, DamBreak, Supervolcano } from './scenarios.js';
import { Meteoryt, DeszczMeteorytow, ROZMIARY } from './meteoryt.js';
import { Godzilla } from './potwor.js';

// Lista katastrof w kolejności przycisków i klawiszy. target: trzeba wskazać miejsce; grupa: przyciski w jednym rzędzie menu
const met = (k, krotko) => ({ key: 'meteor_' + k, name: ROZMIARY[k].name, krotko, grupa: 'meteor', target: true, make: (c, p) => new Meteoryt(c, p, ROZMIARY[k]), hint: 'wskaż miejsce uderzenia' });
export const DISASTERS = [
  { key: 'avalanche', name: 'Lawina', target: true, make: (c, p) => new Avalanche(c, p), hint: 'wskaż zbocze w górach' },
  { key: 'flood', name: 'Powódź', target: false, moc: true, make: (c) => new Flood(c), hint: 'ulewa i wezbrana rzeka' },
  { key: 'quake', name: 'Trzęsienie ziemi', target: true, moc: true, make: (c, p) => new Earthquake(c, p), hint: 'wskaż epicentrum' },
  { key: 'nuke', name: 'Bomba atomowa', target: true, moc: true, make: (c, p) => new Nuke(c, p), hint: 'wskaż cel' },
  { key: 'tsunami', name: 'Tsunami', target: false, moc: true, make: (c) => new Tsunami(c), hint: 'fala z morza' },
  { key: 'fire', name: 'Pożar lasu', target: true, make: (c, p) => new ForestFire(c, p), hint: 'wskaż las' },
  { key: 'dam', name: 'Urwanie tamy', target: false, make: (c) => new DamBreak(c), hint: 'zapora w górach' },
  { key: 'volcano', name: 'Superwulkan', target: false, make: (c) => new Supervolcano(c), hint: 'erupcja wulkanu' },
  { key: 'godzilla', name: 'Godzilla', grupa: 'potwor', target: true, make: (c, p) => Godzilla.wezwij(c, p), hint: 'wskaż, dokąd ma iść — wyjdzie z morza' },
  met('maly', 'Mały'), met('sredni', 'Średni'), met('wielki', 'Wielki'), met('zaglada', 'Zagłada'),
  { key: 'meteor_deszcz', name: 'Deszcz meteorytów', krotko: 'Deszcz', grupa: 'meteor', target: true, make: (c, p) => new DeszczMeteorytow(c, p), hint: 'wskaż środek ostrzału' },
];
// klawisze: 1–8 dawne katastrofy, 9 Godzilla, Z X C N M — meteoryty od najmniejszego do deszczu (V to reset widoku)
export const KLAWISZE = { 1: 0, 2: 1, 3: 2, 4: 3, 5: 4, 6: 5, 7: 6, 8: 7, 9: 8, z: 9, x: 10, c: 11, n: 12, m: 13 };
