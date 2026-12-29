// Transforme un texte médical écrit en texte prononçable par une voix de synthèse.
// Le texte affiché garde « 2 mg/kg » ; seule la voix reçoit « 2 milligrammes par kilo ».
(function (root) {
  const NUM = {
    'kg': 'kilos', 'mg': 'milligrammes', 'g': 'grammes', 'µg': 'microgrammes', 'mcg': 'microgrammes', 'ng': 'nanogrammes',
    'mL': 'millilitres', 'ml': 'millilitres', 'cL': 'centilitres', 'dL': 'décilitres', 'L': 'litres', 'l': 'litres',
    'mmol': 'millimoles', 'µmol': 'micromoles', 'mol': 'moles', 'mEq': 'milliéquivalents', 'mosm': 'milliosmoles', 'mOsm': 'milliosmoles',
    'UI': 'unités internationales', 'mUI': 'milli-unités internationales', 'U': 'unités', 'G': 'giga',
    'mmHg': 'millimètres de mercure', 'cmH2O': "centimètres d'eau", 'cmH₂O': "centimètres d'eau", 'kPa': 'kilopascals',
    'h': 'heures', 'min': 'minutes', 's': 'secondes', 'sec': 'secondes', 'ms': 'millisecondes', 'j': 'jours',
    'cm': 'centimètres', 'mm': 'millimètres', 'µm': 'micromètres', 'm': 'mètres', 'm2': 'mètres carrés', 'm²': 'mètres carrés',
    '°C': 'degrés', 'J': 'joules', 'Hz': 'hertz', 'MHz': 'mégahertz', 'mA': 'milliampères', 'kcal': 'kilocalories',
    'bpm': 'battements par minute', '%': 'pour cent'
  };
  const DEN = {
    'kg': 'kilo', 'g': 'gramme', 'mg': 'milligramme', 'mL': 'millilitre', 'ml': 'millilitre', 'dL': 'décilitre', 'dl': 'décilitre',
    'L': 'litre', 'l': 'litre', 'h': 'heure', 'min': 'minute', 's': 'seconde', 'j': 'jour', 'jour': 'jour', 'm2': 'mètre carré', 'm²': 'mètre carré',
    'mmol': 'millimole', 'mm3': 'millimètre cube', 'mm³': 'millimètre cube', 'prise': 'prise', 'dose': 'dose'
  };
  const ROM = { I: '1', II: '2', III: '3', IV: '4', V: '5', VI: '6' };
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const alt = o => Object.keys(o).sort((a, b) => b.length - a.length).map(esc).join('|');
  const FIN = '(?![\\p{L}\\d²³₂])';
  const UNIT = new RegExp('(\\d+(?:,\\d+)?)\\s*(' + alt(NUM) + ')((?:\\s*/\\s*(?:\\d+\\s*)?(?:' + alt(DEN) + ')' + FIN + ')*)' + FIN, 'gu');

  const den = s => {
    const parts = s.split('/').map(x => x.trim()).filter(Boolean);
    return parts.map((x, i) => {
      const m = x.match(/^(\d+)\s*(.+)$/);
      const mot = m ? m[1] + ' ' + (NUM[m[2]] || m[2]) : DEN[x] || x;
      return (i ? ' et par ' : ' par ') + mot;
    }).join('');
  };

  function parler(t) {
    let s = ' ' + String(t) + ' ';
    s = s.replace(/[\u00a0\u202f\u2009]/g, ' ').replace(/μ/g, 'µ').replace(/₂/g, '2').replace(/₃/g, '3');
    s = s.replace(/[*_#`]+/g, '');
    // Nombres
    s = s.replace(/(\d)\.(\d)/g, '$1,$2');
    s = s.replace(/(?<![\d,])(\d{1,3})((?: \d{3})+)(?!\d)/g, (_, a, b) => a + b.replace(/ /g, ''));
    s = s.replace(/\b24\s*h\s*\/\s*24\b/g, '24 heures sur 24').replace(/\b7\s*j\s*\/\s*7\b/g, '7 jours sur 7');
    s = s.replace(/\b(\d{1,2})\s*h\s*(\d{2})\b/g, '$1 heures $2');
    // Force des recommandations
    s = s.replace(/\b(?:GRADE|Grade|grade|G)\s*([12])\s*\+/g, 'grade $1 plus').replace(/\b(?:GRADE|Grade|grade|G)\s*([12])\s*[-−–](?!\d)/g, 'grade $1 moins');
    // Intervalles
    s = s.replace(/(\d)\s*(%|°C)?\s*[-–—]\s*(\d)/g, (_, a, u, b) => a + (u ? ' ' + u : '') + ' à ' + b);
    // Chiffres romains après un mot de classification
    s = s.replace(/\b(ASA|NYHA|stades?|grades?|classes?|types?|facteurs?|Mallampati|Cormack|KDIGO)\s+(VI|IV|V|III|II|I)\b/gi, (_, a, r) => a + ' ' + ROM[r.toUpperCase()]);
    // Gaz et sigles physiologiques, avant les unités
    s = s.replace(/\bP\/F\b/g, 'P sur F').replace(/\bPaO2\s*\/\s*FiO2/g, 'P A O 2 sur F I O 2');
    s = s.replace(/\bcm\s*H2O\b/g, 'cmH2O');
    s = s.replace(/\b(SpO2|SaO2|SvO2|ScvO2|PaO2|FiO2|PaCO2|PvCO2|EtCO2|ETCO2|FetCO2|CO2|N2O|HbA1c)\b/g, m => m.toUpperCase().split('').join(' '));
    s = s.replace(/\bH2O\b(?<!cmH2O)/g, 'H 2 O').replace(/\bO2\b/g, 'O 2');
    // Unités
    s = s.replace(UNIT, (_, d, u, r) => d + ' ' + (parseFloat(d.replace(',', '.')) < 2 ? NUM[u].replace(/(\p{L}{3,})s(?!\p{L})/gu, '$1') : NUM[u]) + (r ? den(r) : ''));
    s = s.replace(/\/\s*(kg|h|min|j|jour|L|dL|mL|24 heures)(?![\p{L}\d])/gu, (_, u) => ' par ' + (DEN[u] || u));
    // Symboles
    s = s.replace(/≥|>=/g, ' supérieur ou égal à ').replace(/≤|<=/g, ' inférieur ou égal à ').replace(/</g, ' inférieur à ').replace(/>/g, ' supérieur à ');
    s = s.replace(/±|\+\/-/g, ' plus ou moins ').replace(/≈|~/g, ' environ ').replace(/×/g, ' fois ').replace(/→/g, ', ').replace(/&/g, ' et ').replace(/%/g, ' pour cent');
    // Abréviations usuelles
    s = s.replace(/\bvs\.?(?=\s)/g, 'versus').replace(/\bp\.\s?ex\./g, 'par exemple').replace(/\bcf\.?\s/g, 'voir ').replace(/\bn°\s*/gi, 'numéro ');
    s = s.replace(/\bIV\b/g, 'intraveineux').replace(/\bIVD\b/g, 'intraveineux direct').replace(/\bIVSE\b/g, 'intraveineux à la seringue électrique').replace(/\bIVL\b/g, 'intraveineux lent').replace(/\bSC\b/g, 'sous-cutané');
    s = s.replace(/\s*\(\s*/g, ', ').replace(/\s*\)\s*([.,;:!?])/g, '$1').replace(/\s*\)\s*/g, ', ');
    s = s.replace(/[«»"“”]/g, '').replace(/\s+([.,])/g, '$1').replace(/,\s*,/g, ',').replace(/\s{2,}/g, ' ');
    return s.trim();
  }
  // --- Écriture en toutes lettres, pour les voix neuronales qui trébuchent sur les chiffres ---
  const U = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
  const DZ = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];
  function entier(n, fin = true) {
    if (n < 20) return U[n];
    if (n < 100) { const d = Math.floor(n / 10), dix = d === 7 || d === 9, u = n % 10 + (dix ? 10 : 0); if (!u) return DZ[d] + (d === 8 && fin ? 's' : ''); return DZ[d] + ((u === 1 || u === 11) && d < 8 ? ' et ' : '-') + U[u]; }
    if (n < 1000) { const c = Math.floor(n / 100), q = n % 100; return (c > 1 ? U[c] + ' cent' + (q || !fin ? '' : 's') : 'cent') + (q ? ' ' + entier(q, fin) : ''); }
    if (n < 1e6) { const m = Math.floor(n / 1000), q = n % 1000; return (m > 1 ? entier(m, false) + ' ' : '') + 'mille' + (q ? ' ' + entier(q, fin) : ''); }
    if (n < 1e9) { const m = Math.floor(n / 1e6), q = n % 1e6; return entier(m) + ' million' + (m > 1 ? 's' : '') + (q ? ' ' + entier(q, fin) : ''); }
    return String(n).split('').map(c => U[+c]).join(' ');
  }
  function nombre(t, fem) {
    const [a, b] = t.split(','); let x = /^0\d/.test(a) ? a.split('').map(c => U[+c]).join(' ') : entier(+a);
    if (b == null) return fem ? x.replace(/un$/, 'une') : x;
    const z = b.match(/^0*/)[0].length, q = b.slice(z); return x + ' virgule ' + 'zéro '.repeat(z) + (q ? (q.length > 3 ? q.split('').map(c => U[+c]).join(' ') : entier(+q)) : '').trim();
  }
  const FEM = 'heures?|minutes?|secondes?|unités?|milli-unités?|semaines?|années?|doses?|injections?|ampoules?|gouttes?|fois|prises?|recommandations?|études?|séances?|équipes?|femmes?|patientes?|situations?|questions?|étapes?|voies?|seringues?|perfusions?|moles?|millimoles?|micromoles?';
  const ORD = { 1: 'premier', 2: 'deuxième', 3: 'troisième', 4: 'quatrième', 5: 'cinquième', 6: 'sixième', 7: 'septième', 8: 'huitième', 9: 'neuvième', 10: 'dixième' };
  const LET = { A: 'a', B: 'bé', C: 'cé', D: 'dé', E: 'e', F: 'effe', G: 'gé', H: 'hache', I: 'i', J: 'ji', K: 'ka', L: 'elle', M: 'emme', N: 'enne', O: 'o', P: 'pé', Q: 'ku', R: 'erre', S: 'esse', T: 'té', U: 'u', V: 'vé', W: 'double vé', X: 'ixe', Y: 'i grec', Z: 'zède' };
  // Sigles qui se lisent comme un mot ; tous les autres s'épellent.
  const MOTS = new Set('SFAR SAMU SMUR PAM SOFA SIRS PEEP PEP RASS TOF MAC AIVOC EVA SARM COVID KDIGO GRADE HELLP FAST RAAC APACHE AINS BIS NYHA ILCOR CUEN UNESS COX MAPAR'.split(' '));
  function parlerLettres(t) {
    let s = parler(t);
    s = s.replace(/(?<![\p{L}\d])([A-Z])(?: ([A-Z\d]))+(?![\p{L}\d])/gu, m => m.split(' ').map(c => LET[c] || U[+c]).join(' '));
    s = s.replace(/(?<![\p{L}\d])([A-Z])(?=\d{2,}(?![\p{L}\d]))/gu, (m, a) => LET[a] + ' ');
    s = s.replace(/(?<![\p{L}\d])([A-Z]{2,6})(s?)(?![\p{L}\d])/gu, (m, a) => MOTS.has(a) ? (a.length > 3 ? a[0] + a.slice(1).toLowerCase() : a.toLowerCase()) : a.split('').map(c => LET[c]).join(' '));
    s = s.replace(/\b1(?:er)\b/g, 'premier').replace(/\b1(?:ère|re)(?!\p{L})/gu, 'première').replace(/\b(\d+)(?:ème|e)(?!\p{L})/gu, (m, n) => ORD[n] || m);
    s = s.replace(new RegExp('\\d+(?:,\\d+)?(?=\\s+(?:' + FEM + ')(?!\\p{L}))', 'gu'), n => nombre(n, true));
    s = s.replace(/\d+(?:,\d+)?/g, n => nombre(n));
    return s.replace(/(\p{L})-(?=\s)/gu, '$1').replace(/\s{2,}/g, ' ').trim();
  }
  root.parler = parler; root.parlerLettres = parlerLettres;
  if (typeof module !== 'undefined') module.exports = { parler, parlerLettres };
})(typeof window !== 'undefined' ? window : globalThis);
