const rail = document.querySelector('.rail');
const track = rail.querySelector('.months');
const months = [...track.querySelectorAll('input')];
const spread = document.querySelector('.spread');
const places = [...spread.children];
const other = document.querySelector('.other');
const quiet = matchMedia('(prefers-reduced-motion: reduce)');
const destination = document.querySelector('#destination');
const when = document.querySelector('#when');
const monthName = radio => radio.nextElementSibling.textContent;
const nameOf = place => place.querySelector('h3').textContent;
const best = place => place.dataset.months.split(' ');
const leads = ['alps', 'dubai', 'kyoto', 'paris', 'amalfi', 'santorini',
  'como', 'bali', 'amalfi', 'seychelles', 'marrakech', 'maldives'];
// Keep the process photograph distinct from the current destination spread.
const supporting = document.querySelector('.process-photo');
const lake = supporting.firstElementChild;
const dunes = document.querySelector('[data-place="dubai"] picture').cloneNode(true);
for (const image of dunes.children) image.sizes = lake.lastElementChild.sizes;
let current;
const marker = document.querySelector('.hero .sun').cloneNode(true);
track.append(marker);

function align(instant = false) {
  const box = current.parentNode.getBoundingClientRect();
  const viewport = track.getBoundingClientRect();
  track.style.setProperty('--offset', (current.parentNode.offsetLeft + box.width / 2) + 'px');
  track.scrollBy({
    left: box.left + box.width / 2 - viewport.left - viewport.width / 2,
    behavior: instant || quiet.matches ? 'instant' : 'smooth'
  });
}

function selectMonth(radio, initial = false) {
  current = radio;
  radio.checked = true;
  const month = radio.value;
  const returnToTop = !initial && (rail.getBoundingClientRect().top < 1 ||
    spread.getBoundingClientRect().top > innerHeight * .42);
  const active = [];
  const index = [];
  for (const place of places) {
    if (best(place).includes(month)) {
      if (place.dataset.place === leads[month - 1]) active.unshift(place);
      else active.push(place);
    } else {
      const row = document.createElement('button');
      row.type = 'button';
      const dates = document.createElement('span');
      dates.className = 'best';
      dates.textContent = place.querySelector('.best').lastChild.textContent;
      row.append(nameOf(place), dates);
      row.onclick = () => {
        selectMonth(months[best(place)[0] - 1]);
        place.querySelector('a').focus({preventScroll:true});
        place.scrollIntoView({block:'start'});
      };
      index.push(row);
    }
  }
  spread.replaceChildren(...active);
  const photo = active.some(place => place.dataset.place === 'como') ? dunes : lake;
  if (photo !== supporting.firstElementChild) supporting.replaceChildren(photo);
  other.open = false;
  other.querySelector('div').replaceChildren(...index);
  document.querySelector('#selection').textContent =
    monthName(current) + ', ' + active.map(nameOf).join(', ');
  align(initial);
  if (initial) return;
  if (returnToTop) {
    document.querySelector('#calendar').scrollIntoView({block:'start', behavior:'instant'});
  }
  if (quiet.matches) return;
  for (const place of active) {
    place.getAnimations().forEach(animation => animation.cancel());
    place.animate([{opacity:.18, clipPath:'inset(0 0 12% 0)'}, {opacity:1, clipPath:'inset(0)'}],
      {duration:780, easing:'cubic-bezier(.2,.65,.25,1)'});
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
  current.focus({preventScroll:true});
});
rail.hidden = other.hidden = false;
selectMonth(months[new Date().getMonth()], true);
window.addEventListener('resize', () => align(true));
document.fonts.ready.then(() => align(true));

spread.addEventListener('click', event => {
  const link = event.target.closest('a');
  if (!link || event.metaKey || event.ctrlKey) return;
  destination.value = link.closest('article').dataset.place;
  when.value = monthName(current);
});
const form = document.querySelector('form');
form.addEventListener('submit', event => {
  event.preventDefault();
  const notice = document.querySelector('#notice');
  notice.textContent =
    'Формата се свързва с пощата на агенцията при пускането на сайта.';
  notice.scrollIntoView({block:'nearest'});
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
