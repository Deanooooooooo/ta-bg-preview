const EN = document.documentElement.lang === 'en';
const rail = document.querySelector('.rail');
const track = rail.querySelector('.months');
const months = [...track.querySelectorAll('input')];
const spread = document.querySelector('.spread');
const places = [...spread.children];
const other = document.querySelector('.other');
const otherList = other.querySelector('.other-list');
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const destination = document.querySelector('#destination');
const when = document.querySelector('#when');
const monthName = radio => radio.nextElementSibling.textContent;
const nameOf = place => place.querySelector('h3').textContent;
const best = place => place.dataset.months.split(' ');
const leads = ['alps', 'dubai', 'kyoto', 'paris', 'amalfi', 'santorini',
  'como', 'bali', 'amalfi', 'seychelles', 'kyoto-autumn', 'maldives'];
// Keep the services photograph distinct from the current destination spread.
const supporting = document.querySelector('.process-photo');
const lake = supporting.firstElementChild;
const dunes = document.querySelector('[data-place="dubai"] picture').cloneNode(true);
for (const image of dunes.children) image.sizes = lake.lastElementChild.sizes;
let current;
const marker = track.querySelector('.sun');

function align(instant = false) {
  const box = current.parentNode.getBoundingClientRect();
  const viewport = track.getBoundingClientRect();
  track.style.setProperty('--offset', (current.parentNode.offsetLeft + box.width / 2) + 'px');
  track.scrollBy({
    left: box.left + box.width / 2 - viewport.left - viewport.width / 2,
    behavior: instant || quiet.matches ? 'instant' : 'smooth'
  });
}

// Other destinations: one row per place (both seasons of the Alps and Kyoto together),
// with its own months; picking a month opens it in the calendar, nothing is prefilled.
function otherRows(month, activeDests) {
  const groups = new Map();
  for (const place of places) {
    const dest = place.dataset.dest;
    if (activeDests.has(dest)) continue;
    if (!groups.has(dest)) groups.set(dest, []);
    groups.get(dest).push(place);
  }
  return [...groups.values()].map(group => {
    const row = document.createElement('div');
    row.className = 'other-row';
    const thumb = group[0].querySelector('picture').cloneNode(true);
    thumb.querySelector('img').sizes = '96px';
    thumb.querySelectorAll('source').forEach(s => s.sizes = '96px');
    const text = document.createElement('div');
    const name = document.createElement('p');
    name.className = 'other-name';
    name.textContent = nameOf(group[0]);
    const pick = document.createElement('div');
    pick.className = 'other-months';
    const ms = [...new Set(group.flatMap(best))].map(Number).sort((a, b) => a - b);
    for (const m of ms) {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = monthName(months[m - 1]);
      b.onclick = () => {
        selectMonth(months[m - 1]);
        const shown = places.find(p => p.dataset.dest === group[0].dataset.dest && best(p).includes(String(m)));
        shown.querySelector('.enq').focus({preventScroll: true});
        shown.scrollIntoView({block: 'start', behavior: quiet.matches ? 'auto' : 'smooth'});
      };
      pick.append(b);
    }
    text.append(name, pick);
    row.append(thumb, text);
    return row;
  });
}

function selectMonth(radio, initial = false) {
  current = radio;
  radio.checked = true;
  const month = radio.value;
  const returnToTop = !initial && (rail.getBoundingClientRect().top < 1 ||
    spread.getBoundingClientRect().top > innerHeight * .42);
  const active = [];
  for (const place of places) {
    if (!best(place).includes(month)) continue;
    if (place.dataset.place === leads[month - 1]) active.unshift(place);
    else active.push(place);
  }
  spread.replaceChildren(...active);
  const photo = active.some(place => place.dataset.place === 'como') ? dunes : lake;
  if (photo !== supporting.firstElementChild) supporting.replaceChildren(photo);
  otherList.replaceChildren(...otherRows(month, new Set(active.map(p => p.dataset.dest))));
  document.querySelector('#selection').textContent =
    monthName(current) + ', ' + active.map(nameOf).join(', ');
  align(initial);
  if (initial) return;
  if (returnToTop) {
    document.querySelector('#calendar').scrollIntoView({block: 'start', behavior: 'instant'});
  }
  if (quiet.matches) return;
  for (const place of active) {
    place.getAnimations().forEach(animation => animation.cancel());
    place.animate([{opacity: .18, clipPath: 'inset(0 0 12% 0)'}, {opacity: 1, clipPath: 'inset(0)'}],
      {duration: 780, easing: 'cubic-bezier(.2,.65,.25,1)'});
  }
}

track.addEventListener('change', event => selectMonth(event.target));
rail.querySelectorAll('button').forEach((button, i) => {
  const step = i === 0 ? -1 : 1;
  button.onclick = () => selectMonth(months[(months.indexOf(current) + step + 12) % 12]);
});
track.addEventListener('keydown', event => {
  if (event.key !== 'Home' && event.key !== 'End') return;
  event.preventDefault();
  selectMonth(months[event.key === 'Home' ? 0 : 11]);
  current.focus({preventScroll: true});
});
rail.hidden = other.hidden = false;
selectMonth(months[new Date().getMonth()], true);
window.addEventListener('resize', () => align(true));
document.fonts.ready.then(() => align(true));

// The visible "Enquire about X" link carries the place and the chosen month into the form.
spread.addEventListener('click', event => {
  const link = event.target.closest('a.enq');
  if (!link || event.metaKey || event.ctrlKey) return;
  destination.value = link.closest('article').dataset.dest;
  when.value = monthName(current);
});
const form = document.querySelector('form');
form.addEventListener('submit', event => {
  event.preventDefault();
  const notice = document.querySelector('#notice');
  notice.textContent = EN ? 'This is a sample form: the enquiry was not sent.' : 'Това е примерна форма: запитването не е изпратено.';
  notice.scrollIntoView({block: 'nearest'});
});
form.querySelector('button').disabled = false;

const menu = document.querySelector('.menu');
const nav = document.querySelector('nav');
menu.hidden = false;
function toggle(open) {
  menu.setAttribute('aria-expanded', String(open));
}
menu.onclick = () => toggle(menu.getAttribute('aria-expanded') !== 'true');
document.addEventListener('click', event => {
  if (!menu.contains(event.target)) toggle(false);
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggle(false);
    menu.focus();
  }
});
nav.addEventListener('focusout', event => {
  if (!nav.contains(event.relatedTarget) && event.relatedTarget !== menu) toggle(false);
});
