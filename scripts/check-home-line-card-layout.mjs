// Prepared browser regression; run manually on an isolated development Home with
// explicit test providers and a disposable Chromium profile. No real account.
// HOME_CARD_CDP_URL=http://127.0.0.1:9338 HOME_CARD_TARGET_ID=<test-tab-id>
// HOME_CARD_FIXTURE_SESSION=1 node scripts/check-home-line-card-layout.mjs
// Does not navigate, click actions, clear storage, or save screenshots/user data.
import assert from 'node:assert/strict';

assert.equal(process.env.HOME_CARD_FIXTURE_SESSION, '1', 'Use an explicit fixture session');
const targetId = process.env.HOME_CARD_TARGET_ID;
assert(targetId, 'Select the disposable test tab explicitly');
const endpoint = process.env.HOME_CARD_CDP_URL ?? 'http://127.0.0.1:9338';
const tabs = await (await fetch(`${endpoint}/json/list`)).json();
const tab = tabs.find((candidate) => candidate.id === targetId);
assert(tab, 'Test tab was not found');
assert.equal(new URL(tab.url).pathname, '/home', 'Open the isolated Home first');
const socket = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  socket.addEventListener('open', resolve, { once: true });
  socket.addEventListener('error', reject, { once: true });
});
let sequence = 0;
const pending = new Map();
socket.addEventListener('message', ({ data }) => {
  const message = JSON.parse(data);
  const item = pending.get(message.id);
  if (!item) return;
  pending.delete(message.id);
  clearTimeout(item.timeout);
  if (message.error) item.reject(new Error(message.error.message));
  else item.resolve(message.result);
});
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP timeout: ${method}`));
    }, 15000);
    pending.set(id, { resolve, reject, timeout });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  assert(!result.exceptionDetails, 'Browser evaluation failed');
  return result.result.value;
}

// All optional values below are explicit test fixtures, never runtime fallbacks.
const populated = {
  nextArrival: { minutes: 4, sourceLabel: 'Fixture de previsão' },
  distance: {
    meters: 250,
    subject: 'stop',
    referenceLabel: 'origem consultada no teste',
    sourceLabel: 'Fixture de distância',
  },
  time: { kind: 'estimated', iso: '2026-01-01T12:15:00Z', sourceLabel: 'Fixture de horário' },
  frequency: { minutes: 12, sourceLabel: 'Fixture de frequência' },
};
let initialized = false;
try {
  await send('Runtime.enable');
  assert(await evaluate(`(() => {
    const host = document.querySelector('app-line-card');
    const component = host && window.ng?.getComponent(host);
    if (!component || !window.ng.applyChanges) return false;
    window.__homeCardLayoutTest = {component, line: component.line, presentation: component.presentation};
    component.line = {...component.line, destination: 'Destino extenso para verificar truncamento controlado'};
    return true;
  })()`), 'Development Angular hooks and a rendered Home card are required');
  initialized = true;
  for (const width of [320, 360, 390]) {
    await send('Emulation.setDeviceMetricsOverride', {
      width, height: 844, deviceScaleFactor: 1, mobile: true,
    });
    for (const data of [null, populated]) {
      await evaluate(`(() => {
        const {component} = window.__homeCardLayoutTest;
        component.presentation = ${JSON.stringify(data)};
        window.ng.applyChanges(component);
        return new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
      })()`);
      const result = await evaluate(`(() => {
        const card = document.querySelector('.home-line-card');
        const info = card.querySelector('.home-card-info');
        const indicators = card.querySelector('.home-card-indicators');
        const rect = element => {
          const r = element.getBoundingClientRect();
          return {left:r.left, right:r.right, top:r.top, bottom:r.bottom, width:r.width, height:r.height};
        };
        return {
          count: card.children.length,
          areas: [...card.children].map(rect),
          rows: [...info.children].map(rect),
          card: rect(card),
          overflow: card.scrollWidth > card.clientWidth + 1,
          icon: rect(card.querySelector('.home-card-icon')),
          bus: rect(card.querySelector('.home-card-icon app-icon')),
          actions: [...indicators.querySelectorAll('button')].map(rect),
          actionIcons: [...indicators.querySelectorAll('button svg')].map(rect),
          nameFont: parseFloat(getComputedStyle(info.querySelector('.compact-name')).fontSize),
          metadataFont: parseFloat(getComputedStyle(info.querySelector('.compact-frequency')).fontSize),
          empty: [...indicators.querySelectorAll('.metric-unavailable')].every(e => e.textContent.trim() === '—'),
          missing: indicators.querySelectorAll('.metric-unavailable').length,
          noTime: info.textContent.includes('Horário indisponível'),
          noFrequency: info.textContent.includes('Frequência não informada'),
          nameTruncation: getComputedStyle(info.querySelector('.compact-name')).textOverflow
        };
      })()`);
      const label = `${width}px/${data ? 'populated' : 'unavailable'}`;
      assert.equal(result.count, 3, label + ': three horizontal areas');
      assert.equal(result.rows.length, 3, label + ': three information rows');
      assert(result.areas.every((area) => area.width > 0 && area.height > 0), label);
      assert(result.areas[0].right <= result.areas[1].left, label + ': icon before information');
      assert(result.areas[1].right <= result.areas[2].left, label + ': indicators on right');
      assert(result.rows[0].bottom <= result.rows[1].top, label + ': second row');
      assert(result.rows[1].bottom <= result.rows[2].top, label + ': third row');
      assert(!result.overflow, label + ': card has no horizontal overflow');
      assert(result.card.left >= 0 && result.card.right <= width, label + ': inside viewport');
      assert.equal(result.icon.width, 28, label + ': compact square icon');
      assert.equal(result.icon.height, 28, label + ': compact square icon');
      assert.equal(result.bus.width, 16, label + ': compact bus drawing');
      assert(result.card.height <= (data ? 68 : 58), label + ': compact card height');
      assert.equal(result.nameFont, 10.5, label + ': compact heading');
      assert.equal(result.metadataFont, 9, label + ': compact secondary information');
      assert.equal(result.nameTruncation, 'ellipsis', label + ': controlled destination truncation');
      assert.equal(result.actions.length, 2, label + ': favorite and navigation');
      // The compact controls keep 24 px targets; the drawings remain 12/13 px.
      assert(result.actions.every((action) => action.width >= 24 && action.height >= 24 &&
        action.left >= result.areas[2].left && action.right <= result.areas[2].right + 1), label);
      assert.equal(result.actionIcons.length, 2, label + ': SVG heart and chevron');
      assert(result.actionIcons.every((icon) => icon.width >= 12 && icon.width <= 13 &&
        icon.height >= 12 && icon.height <= 13), label + ': compact action drawings');
      assert(result.actions[0].right < result.actions[1].left, label + ': separate action targets');
      if (!data) {
        assert.equal(result.missing, 2, label + ': both unavailable indicators remain');
        assert(result.empty && result.noTime && result.noFrequency, label + ': explicit absence');
      } else {
        assert.equal(result.missing, 0, label + ': sourced values');
        assert(!result.noTime && !result.noFrequency, label + ': populated information');
      }
    }
  }
  console.log('Home card: 320/360/390 px, unavailable and populated fixtures passed');
} finally {
  if (initialized) await evaluate(`(() => {
    const saved = window.__homeCardLayoutTest;
    saved.component.line = saved.line;
    saved.component.presentation = saved.presentation;
    window.ng.applyChanges(saved.component);
    delete window.__homeCardLayoutTest;
  })()`);
  await send('Emulation.clearDeviceMetricsOverride');
  socket.close();
}
