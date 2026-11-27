// map.mjs: draws where each record goes, from check.mjs mapFrom(). No library; colours are in style.css.
const SVG = 'http://www.w3.org/2000/svg';
const WIDTH = 720;
const ROW = 70;
const BOX = 54;
const RECORD_WIDTH = 270;
const PLACE_X = 470;

function node(tag, attributes = {}, text) {
  const item = document.createElementNS(SVG, tag);
  for (const [name, value] of Object.entries(attributes)) item.setAttribute(name, value);
  if (text) item.textContent = text;
  return item;
}

// Split a label so that it fits inside a box.
function wrap(text, width) {
  const lines = [''];
  for (const word of text.split(' ')) {
    const line = lines[lines.length - 1];
    if (line && (line + ' ' + word).length > width) lines.push(word);
    else lines[lines.length - 1] = (line + ' ' + word).trim();
  }
  return lines;
}

function box(svg, x, y, width, label, note, kind) {
  svg.append(node('rect', { x, y, width, height: BOX, rx: 10, class: 'map-box ' + kind }));
  const lines = wrap(label, Math.floor(width / 9));
  if (note) lines.push(note);
  const first = y + BOX / 2 - (lines.length - 1) * 8 + 5;
  const dark = kind === 'map-record' ? ' on-dark' : '';
  lines.forEach((line, i) => svg.append(node('text',
    { x: x + 12, y: first + i * 16, class: (note && i === lines.length - 1 ? 'map-note' : 'map-label') + dark }, line)));
}

// Returns false when there is nothing to draw. `onPick(link, recordName, placeName)` is called for a tapped line.
export function drawMap(container, data, onPick) {
  container.replaceChildren();
  if (!data.links.length) return false;
  const height = Math.max(data.records.length, data.places.length) * ROW;
  const top = (list, i) => (height - list.length * ROW) / 2 + i * ROW + (ROW - BOX) / 2;
  const svg = node('svg', { viewBox: `0 0 ${WIDTH} ${height}`, role: 'group', 'aria-label': 'Where each record goes' });

  for (const link of data.links) {
    const from = data.records.findIndex(record => record.id === link.record);
    const to = data.places.findIndex(place => place.id === link.place);
    const y1 = top(data.records, from) + BOX / 2;
    const y2 = top(data.places, to) + BOX / 2;
    const path = `M ${RECORD_WIDTH} ${y1} C ${RECORD_WIDTH + 100} ${y1}, ${PLACE_X - 100} ${y2}, ${PLACE_X} ${y2}`;
    const group = node('g', { class: 'map-link ' + link.risk, tabindex: 0, role: 'button' });
    const names = [data.records[from].name, data.places[to].label];
    group.append(node('title', {}, names.join(' → ')), node('path', { d: path, class: 'map-line' }),
      node('path', { d: path, class: 'map-hit' }));
    const pick = () => onPick(link, ...names);
    group.addEventListener('click', pick);
    group.addEventListener('keydown', event => (event.key === 'Enter' || event.key === ' ') && pick());
    svg.append(group);
  }
  data.records.forEach((record, i) => {
    const kept = record.years === undefined ? '' : record.years === 'permanent' ? 'kept permanently'
      : 'kept ' + Number(record.years.toFixed(1)) + (record.years === 1 ? ' year' : ' years');
    box(svg, 1, top(data.records, i), RECORD_WIDTH - 1, record.name, kept, 'map-record');
  });
  data.places.forEach((place, i) => {
    const worst = data.links.filter(link => link.place === place.id)
      .reduce((risk, link) => link.risk === 'high' || risk === 'high' ? 'high' : link.risk === 'watch' ? 'watch' : risk, 'ok');
    box(svg, PLACE_X, top(data.places, i), WIDTH - PLACE_X - 1, place.label, '', 'map-' + worst);
  });
  container.append(svg);
  return true;
}
