export type PatronSuggestion = { city: string; name: string; day: string };

// Fixed-date city festivities checked against the reference list on 26 November 2026.
// https://www.uniquevisitor.it/magazine/giorni-di-festa-per-santo-patrono.php
// Movable dates and cities with competing local festivities are deliberately omitted.
const PATRONS: readonly PatronSuggestion[] = [
  {
    "city": "Agrigento",
    "name": "San Gerlando",
    "day": "02-25"
  },
  {
    "city": "Alessandria",
    "name": "San Baudolino",
    "day": "11-10"
  },
  {
    "city": "Ancona",
    "name": "San Ciriaco",
    "day": "05-04"
  },
  {
    "city": "Aosta",
    "name": "San Grato",
    "day": "09-07"
  },
  {
    "city": "Arezzo",
    "name": "San Donato d’Arezzo",
    "day": "08-07"
  },
  {
    "city": "Ascoli Piceno",
    "name": "Sant’Emidio",
    "day": "08-05"
  },
  {
    "city": "Avellino",
    "name": "San Modestino",
    "day": "02-14"
  },
  {
    "city": "Bari",
    "name": "San Nicola",
    "day": "05-08"
  },
  {
    "city": "Barletta",
    "name": "San Ruggero",
    "day": "12-30"
  },
  {
    "city": "Belluno",
    "name": "San Martino di Tours",
    "day": "11-11"
  },
  {
    "city": "Benevento",
    "name": "San Bartolomeo",
    "day": "08-24"
  },
  {
    "city": "Bergamo",
    "name": "Sant’Alessandro di Bergamo",
    "day": "08-26"
  },
  {
    "city": "Biella",
    "name": "Santo Stefano martire",
    "day": "12-26"
  },
  {
    "city": "Bologna",
    "name": "San Petronio",
    "day": "10-04"
  },
  {
    "city": "Brescia",
    "name": "Santi Faustino e Giovita",
    "day": "02-15"
  },
  {
    "city": "Cagliari",
    "name": "San Saturnino",
    "day": "10-30"
  },
  {
    "city": "Caltanissetta",
    "name": "San Michele Arcangelo",
    "day": "09-29"
  },
  {
    "city": "Campobasso",
    "name": "San Giorgio",
    "day": "04-23"
  },
  {
    "city": "Carrara",
    "name": "San Ceccardo",
    "day": "06-16"
  },
  {
    "city": "Caserta",
    "name": "San Sebastiano",
    "day": "01-20"
  },
  {
    "city": "Catania",
    "name": "Sant’Agata",
    "day": "02-05"
  },
  {
    "city": "Catanzaro",
    "name": "San Vitaliano",
    "day": "07-16"
  },
  {
    "city": "Cesena",
    "name": "San Giovanni Battista",
    "day": "06-24"
  },
  {
    "city": "Chieti",
    "name": "San Giustino",
    "day": "05-11"
  },
  {
    "city": "Como",
    "name": "Sant’Abbondio",
    "day": "08-31"
  },
  {
    "city": "Cosenza",
    "name": "Madonna del Pilerio",
    "day": "02-12"
  },
  {
    "city": "Cremona",
    "name": "Sant’Omobono",
    "day": "11-13"
  },
  {
    "city": "Crotone",
    "name": "San Dionigi Areopagita",
    "day": "10-09"
  },
  {
    "city": "Cuneo",
    "name": "San Michele Arcangelo",
    "day": "09-29"
  },
  {
    "city": "Enna",
    "name": "Maria Santissima della Visitazione",
    "day": "07-02"
  },
  {
    "city": "Fermo",
    "name": "Santa Maria Assunta e San Savino",
    "day": "08-16"
  },
  {
    "city": "Ferrara",
    "name": "San Giorgio",
    "day": "04-23"
  },
  {
    "city": "Firenze",
    "name": "San Giovanni Battista",
    "day": "06-24"
  },
  {
    "city": "Foggia",
    "name": "Madonna dei Sette Veli",
    "day": "03-22"
  },
  {
    "city": "Forlì",
    "name": "Madonna del Fuoco",
    "day": "02-04"
  },
  {
    "city": "Frosinone",
    "name": "San Silverio e Sant’Ormisda",
    "day": "06-20"
  },
  {
    "city": "Genova",
    "name": "San Giovanni Battista",
    "day": "06-24"
  },
  {
    "city": "Gorizia",
    "name": "Santi Ilario e Taziano",
    "day": "03-16"
  },
  {
    "city": "Grosseto",
    "name": "San Lorenzo",
    "day": "08-10"
  },
  {
    "city": "Iglesias",
    "name": "Santa Chiara",
    "day": "08-11"
  },
  {
    "city": "Imperia",
    "name": "San Leonardo da Porto Maurizio",
    "day": "11-26"
  },
  {
    "city": "Isernia",
    "name": "San Pietro Celestino (Celestino V)",
    "day": "05-19"
  },
  {
    "city": "L'Aquila",
    "name": "San Massimo d’Aveia",
    "day": "06-10"
  },
  {
    "city": "La Spezia",
    "name": "San Giuseppe",
    "day": "03-19"
  },
  {
    "city": "Latina",
    "name": "Santa Maria Goretti e San Marco Evangelista",
    "day": "07-06"
  },
  {
    "city": "Lecce",
    "name": "Sant’Oronzo",
    "day": "08-26"
  },
  {
    "city": "Lecco",
    "name": "San Niccolò",
    "day": "12-06"
  },
  {
    "city": "Livorno",
    "name": "Santa Giulia",
    "day": "05-22"
  },
  {
    "city": "Lodi",
    "name": "San Bassiano",
    "day": "01-19"
  },
  {
    "city": "Lucca",
    "name": "San Paolino di Lucca",
    "day": "07-12"
  },
  {
    "city": "Macerata",
    "name": "San Giuliano",
    "day": "08-31"
  },
  {
    "city": "Mantova",
    "name": "Sant’Anselmo da Baggio",
    "day": "03-18"
  },
  {
    "city": "Massa",
    "name": "San Francesco d’Assisi",
    "day": "10-04"
  },
  {
    "city": "Matera",
    "name": "Madonna della Bruna",
    "day": "07-02"
  },
  {
    "city": "Messina",
    "name": "Madonna della Lettera",
    "day": "06-03"
  },
  {
    "city": "Milano",
    "name": "Sant’Ambrogio",
    "day": "12-07"
  },
  {
    "city": "Modena",
    "name": "San Geminiano",
    "day": "01-31"
  },
  {
    "city": "Monza",
    "name": "San Giovanni Battista",
    "day": "06-24"
  },
  {
    "city": "Napoli",
    "name": "San Gennaro",
    "day": "09-19"
  },
  {
    "city": "Novara",
    "name": "San Gaudenzio",
    "day": "01-22"
  },
  {
    "city": "Nuoro",
    "name": "Nostra Signora della Neve",
    "day": "08-05"
  },
  {
    "city": "Olbia",
    "name": "San Simplicio",
    "day": "05-15"
  },
  {
    "city": "Oristano",
    "name": "Sant’Archelao",
    "day": "02-13"
  },
  {
    "city": "Padova",
    "name": "Sant’Antonio da Padova",
    "day": "06-13"
  },
  {
    "city": "Palermo",
    "name": "Santa Rosalia",
    "day": "07-15"
  },
  {
    "city": "Parma",
    "name": "Sant’Ilario",
    "day": "01-13"
  },
  {
    "city": "Pavia",
    "name": "San Siro",
    "day": "12-09"
  },
  {
    "city": "Perugia",
    "name": "San Costanzo",
    "day": "01-29"
  },
  {
    "city": "Pesaro",
    "name": "San Terenzio",
    "day": "09-24"
  },
  {
    "city": "Pescara",
    "name": "San Cetteo",
    "day": "10-10"
  },
  {
    "city": "Piacenza",
    "name": "Sant’Antonino",
    "day": "07-04"
  },
  {
    "city": "Pisa",
    "name": "San Ranieri",
    "day": "06-17"
  },
  {
    "city": "Pistoia",
    "name": "San Jacopo",
    "day": "07-25"
  },
  {
    "city": "Potenza",
    "name": "San Gerardo di Potenza",
    "day": "05-30"
  },
  {
    "city": "Ragusa",
    "name": "San Giovanni Battista",
    "day": "08-29"
  },
  {
    "city": "Ravenna",
    "name": "Sant’Apollinare",
    "day": "07-23"
  },
  {
    "city": "Reggio Calabria",
    "name": "San Giorgio",
    "day": "04-23"
  },
  {
    "city": "Reggio Emilia",
    "name": "San Prospero",
    "day": "11-24"
  },
  {
    "city": "Rieti",
    "name": "Santa Barbara",
    "day": "12-04"
  },
  {
    "city": "Rimini",
    "name": "San Gaudenzio",
    "day": "10-14"
  },
  {
    "city": "Roma",
    "name": "Santi Pietro e Paolo",
    "day": "06-29"
  },
  {
    "city": "Rovigo",
    "name": "San Bellino",
    "day": "11-26"
  },
  {
    "city": "Salerno",
    "name": "San Matteo",
    "day": "09-21"
  },
  {
    "city": "Sassari",
    "name": "San Nicola",
    "day": "12-06"
  },
  {
    "city": "Savona",
    "name": "Nostra Signora della Misericordia",
    "day": "03-18"
  },
  {
    "city": "Siena",
    "name": "Sant’Ansano",
    "day": "12-01"
  },
  {
    "city": "Siracusa",
    "name": "Santa Lucia da Siracusa",
    "day": "12-13"
  },
  {
    "city": "Sondrio",
    "name": "Santi Gervasio e Protasio",
    "day": "06-19"
  },
  {
    "city": "Taranto",
    "name": "San Cataldo",
    "day": "05-10"
  },
  {
    "city": "Teramo",
    "name": "San Berardo da Pagliara",
    "day": "12-19"
  },
  {
    "city": "Terni",
    "name": "San Valentino",
    "day": "02-14"
  },
  {
    "city": "Torino",
    "name": "San Giovanni Battista",
    "day": "06-24"
  },
  {
    "city": "Trapani",
    "name": "Sant’Alberto degli Abati",
    "day": "08-07"
  },
  {
    "city": "Trento",
    "name": "San Vigilio",
    "day": "06-26"
  },
  {
    "city": "Treviso",
    "name": "San Liberale",
    "day": "04-27"
  },
  {
    "city": "Trieste",
    "name": "San Giusto",
    "day": "11-03"
  },
  {
    "city": "Udine",
    "name": "Santi Ermacora e Fortunato",
    "day": "07-12"
  },
  {
    "city": "Varese",
    "name": "San Vittore il Moro",
    "day": "05-08"
  },
  {
    "city": "Verbania",
    "name": "San Vittore",
    "day": "05-08"
  },
  {
    "city": "Vercelli",
    "name": "Sant’Eusebio",
    "day": "08-01"
  },
  {
    "city": "Verona",
    "name": "San Zeno",
    "day": "05-21"
  },
  {
    "city": "Vibo Valentia",
    "name": "San Leoluca",
    "day": "03-01"
  },
  {
    "city": "Vicenza",
    "name": "Madonna di Monte Berico",
    "day": "09-08"
  },
  {
    "city": "Viterbo",
    "name": "Santa Rosa",
    "day": "09-04"
  }
];

function normalize(value: string): string {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[’']/g, " ").replace(/\s+/g, " ").trim();
}

/** Match only a municipality at the end of an address, never a street name. */
export function suggestPatron(address: string | null): PatronSuggestion | null {
  if (!address) return null;
  const value = normalize(address).replace(/[,\s]+italia$/, "").replace(/\s*\([a-z]{2}\)$/, "").replace(/[,\s]+[a-z]{2}$/, "").trim();
  for (const patron of PATRONS) {
    const city = normalize(patron.city);
    if (value === city) return patron;
    if (!value.endsWith(` ${city}`) && !value.endsWith(`,${city}`)) continue;
    const prefix = value.slice(0, -city.length).trim();
    if (/[\d,]/.test(prefix)) return patron;
  }
  return null;
}
