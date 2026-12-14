const get = id => document.getElementById(id);
const money = value => value.toLocaleString('en-US', {style:'currency', currency:'USD'});
const cents = value => Math.round((value + Number.EPSILON) * 100);
const average = 8.99;
let difference = 0;
let basePrice = 0;
let byPayment = false;
let lastPayment = 0;
let keepOriginalPrice = false;
const specs = [
  ['price','Vehicle price',28000,80000,500,'$',10000],
  ['target','Monthly payment',500,1500,5,'$',500],
  ['down','Down payment',4000,0,0.01,'$',10000],
  ['apr','Interest rate (APR)',6.5,28,0.01,'%',10]
];

// Work in hundredths to keep repeated steps exact, including fractional APRs.
function createRoller(field, input, name, increment) {
  const roller = document.createElement('div');
  roller.className = 'roller';
  roller.innerHTML = `
    <button type="button" aria-label="Decrease ${name}">−</button>
    <div class="drum" role="slider" tabindex="0" aria-label="${name}" aria-valuemin="0">
      <div class="reel" aria-hidden="true"><span></span><strong></strong><span></span></div>
    </div>
    <button type="button" aria-label="Increase ${name}">+</button>`;
  field.append(roller);
  const [minus,plus] = roller.querySelectorAll('button');
  const drum = roller.querySelector('.drum');
  const reel = roller.querySelector('.reel');
  const current = () => cents(Number(input.value));
  const maximum = () => cents(Number(input.max));
  const formatter = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: input.id==='apr' ? 2 : 0, maximumFractionDigits: 2
  });
  function label(amount) {
    const number = formatter.format(amount/100);
    return input.id==='apr' ? number+'%' : '$'+number;
  }
  function sync(value) {
    const amount = cents(value);
    const max = maximum();
    minus.disabled = amount<=0;
    plus.disabled = amount>=max;
    drum.setAttribute('aria-valuemax',max/100);
    drum.setAttribute('aria-valuenow',amount/100);
    drum.setAttribute('aria-valuetext',label(amount));
    const [left,center,right] = reel.children;
    left.textContent = minus.disabled ? '' : label(Math.max(0,amount-increment));
    center.textContent = label(amount);
    right.textContent = plus.disabled ? '' : label(Math.min(max,amount+increment));
    drum.classList.toggle('wide',center.textContent.length>8);
  }
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  function change(requested) {
    const previous = current();
    const next = Math.min(maximum(),Math.max(0,requested));
    if (next===previous) return;
    input.value = next/100;
    input.dispatchEvent(new Event('input'));
    if (!reduced.matches) {
      reel.getAnimations().forEach(animation => animation.cancel());
      const offset = next>previous ? '33.333%' : '-33.333%';
      reel.animate([{transform:'translateX('+offset+')'},{transform:'translateX(0)'}],
        {duration:drag ? 85 : 165,easing:'ease-out'});
    }
  }
  const step = direction => change(current()+direction*increment);
  minus.onclick = () => step(-1);
  plus.onclick = () => step(1);
  drum.onkeydown = event => {
    const steps = {ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1,PageDown:-10,PageUp:10};
    if (event.key==='Home') change(0);
    else if (event.key==='End') change(maximum());
    else if (Object.hasOwn(steps,event.key)) step(steps[event.key]);
    else return;
    event.preventDefault();
  };
  let drag = null;
  drum.onpointerdown = event => {
    if (event.button!==0 || drag) return;
    drum.setPointerCapture(event.pointerId);
    drum.focus({preventScroll:true});
    drag = {id:event.pointerId, x:event.clientX, moved:false, amount:current()};
  };
  drum.onpointermove = event => {
    if (drag?.id!==event.pointerId) return;
    const distance = event.clientX-drag.x;
    const pixels = Math.abs(distance);
    if (pixels<5 && !drag.moved) return;
    drag.moved = true;
    // A short pull nudges one notch. Longer pulls accelerate through the scale.
    const steps = Math.round(pixels/10 + Math.max(0,pixels-40)**2/550);
    change(drag.amount + Math.sign(distance)*steps*increment);
  };
  drum.onpointerup = event => {
    if (drag?.id!==event.pointerId) return;
    const tap = !drag.moved;
    drag = null;
    if (tap) {
      const bounds = drum.getBoundingClientRect();
      const position = (event.clientX-bounds.left)/bounds.width;
      if (position<1/3) step(-1);
      if (position>2/3) step(1);
    }
  };
  drum.onlostpointercapture = () => { drag = null; };
  return sync;
}

for (const [id, name, initial, max, step, unit, rollerStep] of specs) {
  const field = document.createElement('div');
  field.className = 'field';
  const number = '<input type="number" min="0" step=".01" max="'+(id==='apr'?28:1000000)+'" id="'+id+'" value="'+initial+'">';
  const label = id === 'down'
    ? '<div><label for="down">Down payment</label><small id="downStrength" role="status"></small></div>'
    : `<label for="${id}">${name}</label>`;
  field.innerHTML = `<div class="row">${label}
    <div class="input">${unit==='$'?unit+number:number+unit}</div></div>
    <div class="dial"><input type="range" min="0" max="${max}" step="${step}" value="${initial}" aria-label="${name} adjustment"></div>`;
  get(id==='apr' ? 'rateField' : 'fields').append(field);
  field.id = id+'Field';
  const dial = field.querySelector('.dial');
  const range = dial.firstChild;
  const sliderMin = id === 'apr' ? 4.5 : 0;
  range.min = sliderMin;
  const input = get(id);
  const syncRoller = createRoller(field,input,name,rollerStep);
  function sync() {
    const value = Math.max(0, Math.min(Number(input.max), Number(input.value)));
    if (id==='down') {
      range.max = byPayment ? Math.max(30000, Math.ceil(value/30000)*30000) : input.max;
    } else {
      range.max = Math.max(max, Math.ceil(value/max)*max);
    }
    const sliderValue = Math.max(sliderMin, value);
    const span = Number(range.max) - sliderMin;
    const fraction = span > 0 ? (sliderValue - sliderMin) / span : 0;
    range.value = sliderValue;
    dial.style.setProperty('--fill', (100*fraction)+'%');
    syncRoller(value);
  }
  input.addEventListener('input',sync);
  input.addEventListener('preset',sync);
  range.oninput = () => {
    input.value = range.value;
    input.dispatchEvent(new Event('input'));
  };
  sync();
}

let selectedTier = '';
function selectTier(value) {
  selectedTier = value;
  for (const button of get('tier').children) {
    button.setAttribute('aria-pressed', button.value === value);
  }
}
selectTier('');
const aprInput = get('apr');
let manualRate = aprInput.value;
function excellentRate(months) {
  if (months <= 36) return 5.09;
  if (months <= 60) return 6.19;
  if (months <= 72) return 6.29;
  return 7.88;
}
function applyTier() {
  const months = Number(get('months').value);
  aprInput.value = selectedTier === 'excellent' ? excellentRate(months) : selectedTier || manualRate;
  aprInput.dispatchEvent(new Event('preset'));
  render();
}
for (const button of get('tier').children) {
  button.onclick = () => {
    selectTier(button.value);
    applyTier();
  };
}
aprInput.addEventListener('input', () => {
  selectTier('');
  if (aprInput.value && aprInput.validity.valid) manualRate = aprInput.value;
});
get('months').addEventListener('input', () => {
  if (selectedTier === 'excellent') applyTier();
});

function toggle(id, action) {
  const buttons = [...get(id).children];
  buttons.forEach((button,index) => button.onclick = () => {
    buttons.forEach(item => item.setAttribute('aria-pressed',item===button));
    action(index===1);
  });
}
toggle('style', active => document.body.classList.toggle('rolling',active));
for (const months of [48, 60, 66, 72, 75, 78]) {
  const button = document.createElement('button');
  button.textContent = months;
  button.setAttribute('aria-label',months+' months');
  button.onclick = () => { get('months').value = months; get('months').dispatchEvent(new Event('input')); };
  get('terms').append(button);
}

const area = get('area');
const countyName = city => city==='County'||city==='Unincorporated';
function loadAreas() {
  const match = zipCodes[get('zip').value];
  const [place,county] = match || [];
  area.replaceChildren(new Option('California average',average));
  const sorted = Object.keys(counties).sort();
  if (county) sorted.unshift(...sorted.splice(sorted.indexOf(county),1));
  for (const name of sorted) {
    const group = document.createElement('optgroup');
    group.label = name+' County';
    const cities = counties[name];
    for (const city of Object.keys(cities).sort()) {
      const label = countyName(city) ? name+' County (uninc.)' : city;
      const option = new Option(label,cities[city]);
      group.append(option);
      if (name===county && (city===place || (!(place in cities) && countyName(city)))) {
        option.selected=true;
      }
    }
    area.append(group);
  }
  get('override').value='';
  render();
}
get('zip').oninput = loadAreas;
area.onchange = () => { get('override').value=''; render(); };

const downField = get('down');
downField.setAttribute('aria-describedby', 'downStrength');

function downPaymentLabel(down, price, estimatedTax) {
  if (down === 0) return 'Zero down';
  if (price <= 0) return '';
  if (down <= estimatedTax) return 'Low down payment';
  if (down * 100 <= price * 15) return 'Good down payment';
  if (down * 100 < price * 30) return 'Strong down payment';
  return 'Very strong down payment';
}

// Preserve the intended amount while a replacement price is being typed digit by digit.
let pendingDown = null;
for (const id of ['price','fees','override','zip']) {
  const field = get(id);
  field.addEventListener('focus', () => { pendingDown = downField.value; });
  field.addEventListener('blur', () => { pendingDown = null; });
}
function updateDownLimit(price,total) {
  const desired = pendingDown ?? downField.value;
  downField.max = total/100;
  if (desired !== '' && (pendingDown !== null || Number(desired)>total/100)) {
    downField.value = Math.min(Number(desired),total/100);
  }
  downField.dispatchEvent(new Event('preset'));
  const split = total ? price/total : 1;
  get('downField').style.setProperty('--split', split*100+'%');
  get('vehicleLimit').querySelector('strong').textContent = money(price/100);
  get('totalLimit').querySelector('strong').textContent = money(total/100);
  const extra = cents(Number(downField.value))-price;
  get('downNote').textContent = extra>0 ? money(extra/100)+' of your down payment covers tax and fees.' : '';
  get('downField').classList.toggle('extra',extra>0);
}
function setDown(value) {
  downField.value = value;
  downField.dispatchEvent(new Event('input'));
}
get('vehicleLimit').onclick = () => setDown(basePrice);
get('totalLimit').onclick = () => setDown(downField.max);

function setMode(monthly) {
  byPayment = monthly;
  get('priceField').hidden = monthly;
  get('targetField').hidden = !monthly;
  get('unit').hidden = monthly;
  document.querySelector('.limits').hidden = monthly;
  get('downNote').hidden = monthly;
  get('resultTitle').textContent = monthly ? 'Estimated vehicle price' : 'Estimated monthly payment';
  [...get('modes').children].forEach((button,index) => {
    button.setAttribute('aria-pressed', monthly === (index===1));
  });
  if (monthly) {
    downField.max = 1000000;
    get('downField').style.setProperty('--split','100%');
    get('downField').classList.remove('extra');
    downField.dispatchEvent(new Event('preset'));
  }
}
setMode(false);
toggle('modes', monthly => {
  if (monthly===byPayment) return;
  keepOriginalPrice = monthly && get('error').hidden;
  if (keepOriginalPrice) {
    get('target').value = lastPayment;
    get('target').dispatchEvent(new Event('preset'));
  }
  setMode(monthly);
  render();
});

function payment(principal,apr,months) {
  const rate = apr/1200;
  return rate ? principal*rate/-Math.expm1(-months*Math.log1p(rate)) : principal/months;
}
// Work in cents so rounded sales tax cannot push the loan over budget.
function affordablePrice(target,down,fees,tax,salesTax,apr,months) {
  const loan = Math.floor(target/payment(1,apr,months) + 1e-7);
  const available = loan + down - fees;
  if (available < 0) return -1;
  const price = Math.round(available/(1+tax/100));
  return price + salesTax(price) > available ? price-1 : price;
}

function displayEstimate(id, amount) {
  const output = get(id);
  output.textContent = money(amount);
  output.style.setProperty('--digits', output.textContent.length);
}

function updateMaxCare(monthly, apr, months) {
  const input = get('maxcare');
  const valid = input.validity.valid && (!input.value || Number.isSafeInteger(cents(input.valueAsNumber)));
  const active = valid && input.valueAsNumber > 0 && monthly !== null;
  const note = get('careNote');
  input.setAttribute('aria-invalid', String(!valid));
  document.querySelector('.payment').classList.toggle('withCare', active);
  get('coveredUnit').hidden = !active;
  get('comparisonLabel').textContent = active ? 'New payment without MaxCare' : 'New monthly payment';
  get('costTitle').textContent = active ? 'Cost breakdown without MaxCare' : 'Cost breakdown';
  if (!active) {
    get('covered').textContent = '—';
    note.textContent = valid ? '' : 'Enter a nonnegative price with up to two decimal places.';
    return;
  }
  // Finance the full contract separately from the taxable vehicle balance.
  const extra = payment(input.valueAsNumber, apr, months);
  displayEstimate('covered', monthly + extra);
  note.textContent = '+' + money(extra) + '/mo for MaxCare' + (apr ? ', including interest' : '');
}

function render(editingComparison = false) {
  const zip = get('zip').value;
  const custom = get('override').value!=='';
  const tax = Number(custom?get('override').value:area.value);
  get('percent').textContent = tax+'%';
  const selected = area.selectedOptions[0];
  get('hint').textContent = custom ? 'Using your custom tax rate.' : area.selectedIndex ?
    selected.parentNode.label+' · Verify the registration address.' :
    zip ? 'Enter a valid California ZIP or select a jurisdiction. Using the CA average.' : 'Using the statewide average. Add a ZIP for a local estimate.';
  const months = Number(get('months').value);
  for (const button of get('terms').children) button.setAttribute('aria-pressed', Number(button.textContent)===months);
  let price = cents(Number(get('price').value));

  const apr = Number(aprInput.value);
  get('tierNote').textContent = selectedTier
    ? apr + '% estimated APR · Edit the rate to switch to manual.' +
      (selectedTier==='excellent' && (months<12 || months>84) ? ' Using the nearest published term.' : '')
    : 'Choose a FICO Score 8 range for an illustrative rate.';
  const fees = cents(Number(get('fees').value));
  const multiplier = Math.round(tax*1000);
  const salesTax = amount => Math.round(amount*multiplier/100000);
  // Preserve the exact quoted price on a round trip through a rounded payment.
  if (byPayment && keepOriginalPrice) {
    const existing = price+salesTax(price)+fees-cents(Number(downField.value));
    keepOriginalPrice = cents(payment(existing/100,apr,months)) === cents(Number(get('target').value));
  }
  const source = byPayment ? 'target' : 'price';
  const loanInputs = [source,'down','apr','months','fees','override'];
  const invalidField = id => !get(id).validity.valid || (id!=='override' && !get(id).value);
  let budgetError = '';
  if (byPayment && !keepOriginalPrice && !loanInputs.some(invalidField)) {
    const target = cents(Number(get('target').value));
    price = affordablePrice(target,cents(Number(downField.value)),fees,tax,salesTax,apr,months);
    if (price < 0) budgetError = 'This payment and down payment do not cover the fees.';
    else if (price > cents(Number(get('price').max))) budgetError = 'This payment exceeds the $1 million vehicle price limit.';
    else {
      get('price').value = price/100;
      get('price').dispatchEvent(new Event('preset'));
    }
  }
  const total = price+salesTax(price)+fees;
  const validCost = ['price','fees','override'].every(id => get(id).validity.valid)
    && get('price').value && get('fees').value;
  if (!byPayment && validCost) updateDownLimit(price,total);
  const down = cents(Number(get('down').value));
  const principal = total-down;
  const invalid = loanInputs.find(invalidField);
  let error = budgetError;
  if (invalid) error = 'Check the value for '+get(invalid).labels[0].textContent.trim()+'.';
  if (invalid==='apr') error = 'Enter an APR between 0% and 28%.';
  if (!error && principal<0) error = 'The down payment exceeds the total cost. Reduce it by one cent.';
  get('error').hidden = !error;
  get('error').textContent = error;
  get('shop').hidden = true;
  const strength = error ? '' : downPaymentLabel(down, price, salesTax(price));
  const status = get('downStrength');
  if (status.textContent !== strength) status.textContent = strength;
  if (error) {
    updateMaxCare(null, apr, months);
    for (const id of ['payment','summary','costs','second','delta']) get(id).textContent='—';
    return;
  }
  basePrice = price/100;
  const monthly = payment(principal/100,apr,months);
  const interest = cents(monthly*months)-principal;
  lastPayment = cents(monthly)/100;
  updateMaxCare(monthly, apr, months);
  displayEstimate('payment', byPayment ? basePrice : monthly);
  get('summary').textContent = (byPayment ? money(monthly)+'/mo  ·  ' : '') + months+' months  ·  '+apr+'% APR';
  const costs = [['Vehicle price',price],['Sales tax ('+tax+'%)',salesTax(price)],['Additional fees',fees],
    ['Out-the-door total',total],['Down payment',-down],['Amount financed',principal],['Total interest',interest],['Total cost with interest',total+interest]];
  get('costs').innerHTML = costs.map(([label,amount])=>`<div class="row"><span>${label}</span><span>${money(amount/100)}</span></div>`).join('');
  const other = get('other');
  if (editingComparison!==true) other.value = Math.max(0, Math.round((basePrice+difference)*100)/100);
  const alternate = cents(Number(other.value));
  if (other.value && other.validity.valid && alternate > 0) {
    updateCarMaxSearch(alternate);
  }
  const balance = alternate+salesTax(alternate)+fees-down;
  if (!other.value || !other.validity.valid || balance<0) {
    get('second').textContent = 'Check price';
    get('delta').textContent = '';
    return;
  }
  const next = payment(balance/100,apr,months);
  const change = (cents(next)-cents(monthly))/100;
  get('second').textContent = money(next);
  get('delta').textContent = (change>0?'+':'')+money(change)+'/mo';
}
for (const id of ['price','target','down','months','apr','fees','override','maxcare']) get(id).addEventListener('input',render);
get('other').oninput = () => { difference = Number(get('other').value)-basePrice; render(true); };

function updateCarMaxSearch(priceCents) {
  // Keep whole-dollar inventory prices inside both bounds for fractional estimates.
  const low = Math.max(0, Math.ceil(priceCents / 100) - 8000);
  const high = Math.floor(priceCents / 100) + 1000;
  const link = get('shop');
  link.href = `https://www.carmax.com/cars?price=${low}-${high}`;
  link.hidden = false;
}

function adjustComparison(amount) {
  const other = get('other');
  const current = other.value === '' ? basePrice : Number(other.value);
  const next = Math.min(Number(other.max), Math.max(0, current + amount));
  other.value = cents(next) / 100;
  other.dispatchEvent(new Event('input'));
}
get('minus').onclick = () => adjustComparison(-1000);
get('plus').onclick = () => adjustComparison(1000);
get('reset').onclick = () => {
  setMode(false);
  for (const input of document.querySelectorAll('input:not([type=range])')) input.value=input.defaultValue;
  difference=0;
  get('override').value='';
  area.selectedIndex=0;
  selectTier('');
  loadAreas();
  for (const [id] of specs) get(id).dispatchEvent(new Event('input'));
};
loadAreas();

// Measure against the fixed row so enlarging a range never feeds back into the lens.
const creditRow = get('tier');
const ranges = [...creditRow.querySelectorAll('button:not([value=""])')];
const lensMedia = matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)');
function clearLens() {
  creditRow.classList.remove('magnifying');
  for (const range of ranges) {
    range.style.removeProperty('--zoom');
    range.style.removeProperty('--shift');
  }
}

creditRow.addEventListener('pointermove', event => {
  if (!lensMedia.matches || event.pointerType==='touch' ||
      getComputedStyle(creditRow).getPropertyValue('--lens').trim()!=='on') return;
  const row = creditRow.getBoundingClientRect();
  if (event.clientY<row.top || event.target.closest('button[value=""]')) {
    clearLens();
    return;
  }
  const cell = row.width/ranges.length;
  const focus = Math.max(0,Math.min(ranges.length-1,(event.clientX-row.left)/cell-.5));
  // A bell curve grows the closest label and eases its neighbors out of the way.
  const weights = ranges.map((range,index) => {
    const distance = index-focus;
    const selected = range.getAttribute('aria-pressed')==='true';
    return 1+Math.max(selected ? .22 : 0, .74*Math.exp(-1.6*distance*distance));
  });
  const total = weights.reduce((sum,weight) => sum+weight,0);
  const scale = (ranges.length+.28)/total;
  let left = -.14;
  creditRow.classList.add('magnifying');
  ranges.forEach((range,index) => {
    const zoom = weights[index]*scale;
    const shift = (left+zoom/2-index-.5)*cell;
    range.style.setProperty('--shift',shift+'px');
    range.style.setProperty('--zoom',zoom);
    left += zoom;
  });
});
creditRow.addEventListener('pointerleave',clearLens);
creditRow.addEventListener('pointercancel',clearLens);
lensMedia.addEventListener('change',clearLens);
window.addEventListener('resize',clearLens);

if ('serviceWorker' in navigator && window.isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(error => {
    console.warn('DriveKit offline setup failed', error);
  });
}
