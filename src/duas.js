const FIELDS = ['title', 'arabic', 'pronunciation', 'meaning', 'reference', 'count'];
const TEXTS = ['arabic', 'pronunciation', 'meaning'];

function parseCount(value) {
  const digits = value.replace(/[০-৯]/g, (digit) => '০১২৩৪৫৬৭৮৯'.indexOf(digit));
  return /^[1-9]\d*$/.test(digits) ? Number(digits) : null;
}

// Reads duas.txt. The format is explained at the top of that file.
export function parseDuas(text) {
  const categories = [];
  let dua = null;
  let duaLine = 0;
  let field = null;
  const fail = (line, problem) => { throw new Error(`duas.txt, line ${line}: ${problem}`); };
  const finishDua = () => {
    if (dua && !dua.title) fail(duaLine, 'the title is empty.');
    if (dua && !TEXTS.some((name) => dua[name])) fail(duaLine, 'this dua needs arabic, pronunciation or meaning.');
    dua = null;
    field = null;
  };

  text.split(/\r?\n/).forEach((raw, index) => {
    const number = index + 1;
    // Pasted Arabic can bring invisible direction marks, which would hide a label.
    const line = raw.replace(/^[\s\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]+/, '').trimEnd();
    if (!line || line.startsWith('//')) return;
    if (line.startsWith('#')) {
      finishDua();
      const [bn, en] = line.slice(1).split('|').map((name) => name.trim());
      if (!bn) fail(number, 'write a category name after #.');
      categories.push({ bn, en: en || bn, duas: [] });
      return;
    }
    const label = line.match(/^([a-z]+)\s*:\s*(.*)$/i);
    if (!label) {
      if (!field) fail(number, 'start a dua with "title:".');
      if (field === 'count') fail(number, 'count must be one number on one line.');
      dua[field] = dua[field] ? `${dua[field]}\n${line}` : line;
      return;
    }
    const name = label[1].toLowerCase();
    if (!FIELDS.includes(name)) fail(number, `"${label[1]}:" is not a known label. Use ${FIELDS.join(', ')}.`);
    if (!categories.length) fail(number, 'write a category line starting with # first.');
    if (name === 'title') {
      finishDua();
      dua = {};
      duaLine = number;
      categories.at(-1).duas.push(dua);
    } else if (!dua) {
      fail(number, 'start a dua with "title:".');
    }
    if (name in dua) fail(number, `"${name}:" is written twice for this dua.`);
    field = name;
    dua[name] = name === 'count' ? parseCount(label[2]) : label[2];
    if (dua[name] === null) fail(number, 'count must be a whole number, such as 3.');
  });
  finishDua();
  return categories;
}
