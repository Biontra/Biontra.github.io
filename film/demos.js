// Two small local simulations. They call no AI service and block no real input.
export function mountDemo(slug, el, I) {
  var cleanup = function () {};
  function mountMixen(demo) {
    var timers = [];
    var form = el('form', 'mixen-form');
    var label = el('label', '', 'Example task'); label.htmlFor = 'mixen-task';
    var task = el('input'); task.id = 'mixen-task'; task.name = 'task'; task.type = 'text'; task.maxLength = 160; task.value = I.t('Plan a study app and review its code');
    var controls = el('div', 'demo-controls');
    var run = el('button', 'project-button primary', 'Run simulation'); run.type = 'submit';
    var reset = el('button', 'project-button', 'Reset'); reset.type = 'button'; controls.append(run, reset);
    var error = el('p', 'demo-error'); error.setAttribute('role', 'alert'); error.id = 'mixen-error'; task.setAttribute('aria-describedby', 'mixen-error');
    form.append(label, task, controls, error);
    var pipeline = el('ol', 'agent-pipeline');
    var models = ['Claude', 'Codex', 'Gemini']; var jobs = ['Planning', 'Implementation', 'Review'];
    var nodes = jobs.map(function (job, i) {
      var node = el('li'); node.dataset.state = 'waiting';
      node.append(el('span', 'agent-model', models[i]), el('strong', '', job), el('span', 'agent-state', 'Waiting'));
      pipeline.append(node); return node;
    });
    var status = el('p', 'demo-result', 'Ready for a task'); status.setAttribute('role', 'status');
    function clearTimers() { timers.forEach(clearTimeout); timers = []; }
    function resetDemo() {
      clearTimers(); run.disabled = false; task.disabled = false; task.removeAttribute('aria-invalid'); error.textContent = '';
      nodes.forEach(function (node) { node.dataset.state = 'waiting'; node.querySelector('.agent-state').textContent = I.t('Waiting'); });
      status.textContent = I.t('Ready for a task');
    }
    reset.addEventListener('click', resetDemo);
    form.addEventListener('submit', function (event) {
      event.preventDefault(); resetDemo();
      if (!task.value.trim()) { error.textContent = I.t('Enter a task first.'); task.setAttribute('aria-invalid', 'true'); task.focus(); return; }
      run.disabled = true; task.disabled = true;
      status.textContent = I.t('Sample routing for your task') + ': ' + task.value.trim();
      nodes[0].dataset.state = 'working'; nodes[0].querySelector('.agent-state').textContent = I.t('Working');
      for (var n = 0; n < nodes.length; n++) (function (index) {
        timers.push(setTimeout(function () {
          nodes[index].dataset.state = 'complete'; nodes[index].querySelector('.agent-state').textContent = I.t('Complete');
          if (index + 1 < nodes.length) { nodes[index + 1].dataset.state = 'working'; nodes[index + 1].querySelector('.agent-state').textContent = I.t('Working'); }
          else { run.disabled = false; task.disabled = false; status.textContent = I.t('Simulation finished. This is an example routing, not a live model result.'); }
        }, (index + 1) * 900));
      })(n);
    });
    demo.append(form, pipeline, status); cleanup = clearTimers;
  }
  function mountKilit(demo) {
    var locked = true;
    var controls = el('div', 'demo-controls');
    var toggle = el('button', 'project-button primary', 'Unlock simulation'); toggle.type = 'button'; toggle.setAttribute('aria-pressed', 'true');
    var reset = el('button', 'project-button', 'Reset'); reset.type = 'button'; controls.append(toggle, reset);
    var flow = el('div', 'input-flow');
    var hardware = el('div', 'input-source', 'Hardware input');
    var filter = el('div', 'input-filter'); filter.append(el('span', '', 'Input filter'), el('strong', 'filter-state', 'Locked'));
    var software = el('div', 'input-source', 'Software input'); flow.append(hardware, filter, software);
    var note = el('p', 'filter-note', 'Hardware stops. Software continues.');
    var eventButtons = el('div', 'input-events');
    var status = el('p', 'demo-result', 'No input yet'); status.setAttribute('role', 'status');
    var log = el('ol', 'event-log'); log.setAttribute('aria-live', 'off');
    function setLocked(next) {
      locked = next; demo.dataset.locked = String(locked);
      toggle.textContent = I.t(locked ? 'Unlock simulation' : 'Lock simulation'); toggle.setAttribute('aria-pressed', String(locked));
      filter.querySelector('strong').textContent = I.t(locked ? 'Locked' : 'Unlocked');
      note.textContent = I.t(locked ? 'Hardware stops. Software continues.' : 'All input passes through.');
    }
    [['Keyboard', 'Send a keyboard event'], ['Mouse', 'Send a mouse event'], ['AI agent', 'Send an agent event']].forEach(function (item) {
      var button = el('button', 'project-button', item[0]); button.type = 'button'; button.setAttribute('aria-label', I.t(item[1]));
      button.addEventListener('click', function () {
        var allowed = item[0] === 'AI agent' || !locked;
        var entry = el('li'); entry.dataset.result = allowed ? 'passed' : 'blocked';
        entry.textContent = I.t(item[0]) + ' → ' + I.t(allowed ? 'Passed through' : 'Blocked');
        log.prepend(entry); if (log.children.length > 4) log.lastElementChild.remove();
        status.textContent = entry.textContent;
        flow.dataset.result = allowed ? 'passed' : 'blocked';
        flow.dataset.source = item[0] === 'AI agent' ? 'software' : 'hardware';
        flow.classList.remove('event-pulse'); void flow.offsetWidth; flow.classList.add('event-pulse');
      });
      eventButtons.append(button);
    });
    toggle.addEventListener('click', function () { setLocked(!locked); });
    reset.addEventListener('click', function () { setLocked(true); log.textContent = ''; status.textContent = I.t('No input yet'); delete flow.dataset.result; delete flow.dataset.source; });
    setLocked(true); demo.append(controls, flow, note, eventButtons, status, log);
  }
  var demo = el('section', 'interactive-demo'); demo.dataset.demo = slug;
  var top = el('div', 'demo-heading'); top.append(el('h4', '', 'Interactive demo'), el('span', 'simulation-label', 'Simulation'));
  demo.append(top, el('p', 'demo-disclaimer', 'This is a visual simulation. No AI model is called and no device input is blocked.'));
  if (slug === 'mixen') mountMixen(demo); else mountKilit(demo);
  return { node: demo, stop: cleanup };
}
