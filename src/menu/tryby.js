// Lista wszystkich trybów aplikacji — jedno miejsce, z którego buduje się menu główne (strona i VR).
// Nowy tryb: dopisz tu wiersz, dodaj obrazek assets/menu/<id>.jpg i w stronie trybu wczytaj src/powrot.js.
export const TRYBY = [
  { id: 'miecze', strona: 'miecze.html', nazwa: 'Pojedynek na miecze', opis: 'Prawdziwa szermierka na zamkowym dziedzińcu, jeden na jednego.', kolor: '#8a6a3a' },
  { id: 'jeden', strona: 'jeden.html', nazwa: 'Jeden na wszystkich', opis: 'Sam przeciw całemu klubowi: butelki, krzesła, odebrana broń i zwolnione tempo.', kolor: '#7a2ab0' },
  { id: 'strzelanka', strona: 'strzelanka.html', nazwa: 'Strzelanka', opis: 'Dwie drużyny na jednej mapie. Biegasz, strzelasz i rzucasz granaty.', kolor: '#3a7ac0' },
  { id: 'walka', strona: 'walka.html', nazwa: 'Walka na ulicy', opis: 'Bijatyka wręcz na nocnej ulicy: pięści, kopnięcia, bloki i szefowie.', kolor: '#c0305a' },
  { id: 'okopy', strona: 'trench.html', nazwa: 'Obrona okopów', opis: 'Okopy albo plaża z łodziami desantowymi. Bronisz lub nacierasz.', kolor: '#8a6a3a' },
  { id: 'orbita', strona: 'space.html', nazwa: 'Bitwa na orbicie', opis: 'Pilotuj myśliwiec, zrób abordaż krążownika albo oglądaj bitwę.', kolor: '#4a5ac0' },
  { id: 'godzilla', strona: 'godzilla.html', nazwa: 'Godzilla', opis: 'Jesteś potworem, robotem, bohaterem albo mieszkańcem miasta.', kolor: '#2a7a9a' },
  { id: 'sredniowiecze', strona: 'medieval.html', nazwa: 'Bitwa średniowieczna', opis: 'Dowodzisz rycerzami albo walczysz jako jeden z nich.', kolor: '#a07a2a' },
  { id: 'kostucha', strona: 'reaper.html', nazwa: 'Kostucha', opis: 'Horror w Twoim pokoju. Ktoś wchodzi przez drzwi…', kolor: '#8a2a24' },
  { id: 'artyleria', strona: 'artyleria.html', nazwa: 'Artyleria', opis: 'Bronisz wioski ogniem dział na lewitującej makiecie.', kolor: '#5a8a3a' },
  { id: 'katastrofy', strona: 'disasters.html', nazwa: 'Katastrofy', opis: 'Tornado, tsunami, wulkan, meteoryty i potwór z morza.', kolor: '#c06a24' },
  { id: 'bitwa', strona: 'battle.html', nazwa: 'Bitwa XX wieku', opis: 'Dwie armie walczą same, a Ty dosyłasz posiłki.', kolor: '#4a6a9a' },
  { id: 'flak', strona: 'flak.html', nazwa: 'Flak', opis: 'Obrona przeciwlotnicza: zsynchronizowane salwy w bombowce.', kolor: '#6a7a2a' },
  { id: 'bomba', strona: 'nuke.html', nazwa: 'Bomba w skali', opis: 'Miasto 40 × 40 km i wybuch w prawdziwych proporcjach.', kolor: '#b0441e' },
  { id: 'piny', strona: 'pins.html', nazwa: 'Stół pinów', opis: 'Ruchoma powierzchnia z tysięcy pinów, którą rzeźbisz.', kolor: '#2a7ac0' },
  { id: 'plastelina', strona: 'clay.html', nazwa: 'Plastelina', opis: 'Lepisz dłońmi na obrotowym talerzu.', kolor: '#c07a5a' },
  { id: 'postac', strona: 'character.html', nazwa: 'Postać i ruchy', opis: 'Dziewięć postaci: ciosy, kopnięcia, upadki, taniec, własne pliki ruchu.', kolor: '#b08038' },
];
