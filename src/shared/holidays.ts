// Colombian holidays calculator
// Based on Ley Emiliani (Ley 51 de 1983)

function getEasterDate(year: number): Date {
  // Meeus/Jones/Butcher algorithm for Gregorian calendar
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  
  return new Date(year, month - 1, day);
}

function getNextMonday(date: Date): Date {
  const d = new Date(date);
  const day = d.getDay();
  if (day === 0) {
    // Sunday, move to next Monday
    d.setDate(d.getDate() + 1);
  } else if (day !== 1) {
    // Not Monday, move to next Monday
    d.setDate(d.getDate() + (8 - day));
  }
  return d;
}

export interface Holiday {
  date: Date;
  name: string;
  isMondayLaw: boolean;
}

export function getColombianHolidays(year: number): Holiday[] {
  const holidays: Holiday[] = [];
  
  // Fixed holidays (not moved to Monday)
  holidays.push({ 
    date: new Date(year, 0, 1), 
    name: 'Año Nuevo', 
    isMondayLaw: false 
  });
  
  holidays.push({ 
    date: new Date(year, 4, 1), 
    name: 'Día del Trabajo', 
    isMondayLaw: false 
  });
  
  holidays.push({ 
    date: new Date(year, 6, 20), 
    name: 'Día de la Independencia', 
    isMondayLaw: false 
  });
  
  holidays.push({ 
    date: new Date(year, 7, 7), 
    name: 'Batalla de Boyacá', 
    isMondayLaw: false 
  });
  
  holidays.push({ 
    date: new Date(year, 11, 8), 
    name: 'Inmaculada Concepción', 
    isMondayLaw: false 
  });
  
  holidays.push({ 
    date: new Date(year, 11, 25), 
    name: 'Navidad', 
    isMondayLaw: false 
  });
  
  // Holidays moved to Monday (Ley Emiliani)
  holidays.push({ 
    date: getNextMonday(new Date(year, 0, 6)), 
    name: 'Reyes Magos', 
    isMondayLaw: true 
  });
  
  holidays.push({ 
    date: getNextMonday(new Date(year, 2, 19)), 
    name: 'San José', 
    isMondayLaw: true 
  });
  
  holidays.push({ 
    date: getNextMonday(new Date(year, 5, 29)), 
    name: 'San Pedro y San Pablo', 
    isMondayLaw: true 
  });
  
  holidays.push({ 
    date: getNextMonday(new Date(year, 7, 15)), 
    name: 'Asunción de la Virgen', 
    isMondayLaw: true 
  });
  
  holidays.push({ 
    date: getNextMonday(new Date(year, 9, 12)), 
    name: 'Día de la Raza', 
    isMondayLaw: true 
  });
  
  holidays.push({ 
    date: getNextMonday(new Date(year, 10, 1)), 
    name: 'Todos los Santos', 
    isMondayLaw: true 
  });
  
  holidays.push({ 
    date: getNextMonday(new Date(year, 10, 11)), 
    name: 'Independencia de Cartagena', 
    isMondayLaw: true 
  });
  
  // Easter-based holidays
  const easter = getEasterDate(year);
  
  // Maundy Thursday (3 days before Easter)
  const maundyThursday = new Date(easter);
  maundyThursday.setDate(easter.getDate() - 3);
  holidays.push({ 
    date: maundyThursday, 
    name: 'Jueves Santo', 
    isMondayLaw: false 
  });
  
  // Good Friday (2 days before Easter)
  const goodFriday = new Date(easter);
  goodFriday.setDate(easter.getDate() - 2);
  holidays.push({ 
    date: goodFriday, 
    name: 'Viernes Santo', 
    isMondayLaw: false 
  });
  
  // Ascension (43 days after Easter, moved to Monday)
  const ascension = new Date(easter);
  ascension.setDate(easter.getDate() + 43);
  holidays.push({ 
    date: getNextMonday(ascension), 
    name: 'Ascensión del Señor', 
    isMondayLaw: true 
  });
  
  // Corpus Christi (64 days after Easter, moved to Monday)
  const corpusChristi = new Date(easter);
  corpusChristi.setDate(easter.getDate() + 64);
  holidays.push({ 
    date: getNextMonday(corpusChristi), 
    name: 'Corpus Christi', 
    isMondayLaw: true 
  });
  
  // Sacred Heart (71 days after Easter, moved to Monday)
  const sacredHeart = new Date(easter);
  sacredHeart.setDate(easter.getDate() + 71);
  holidays.push({ 
    date: getNextMonday(sacredHeart), 
    name: 'Sagrado Corazón', 
    isMondayLaw: true 
  });
  
  return holidays.sort((a, b) => a.date.getTime() - b.date.getTime());
}

export function isHoliday(date: Date, holidays: Holiday[]): Holiday | null {
  const dateStr = date.toISOString().split('T')[0];
  const holiday = holidays.find(h => h.date.toISOString().split('T')[0] === dateStr);
  return holiday || null;
}

export function isWeekday(date: Date): boolean {
  const day = date.getDay();
  return day >= 1 && day <= 5; // Monday to Friday
}
