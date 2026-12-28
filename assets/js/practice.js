(() => {
  const book = document.querySelector('.casebook');
  const steps = [...book.querySelectorAll('.case-list section')];
  const links = [...book.querySelectorAll('.case-steps a')];
  const footer = book.querySelector('footer');
  const nav = book.querySelector('.case-steps');
  const selections = new Map();
  const options = [];
  const key = 'wx-report-practice-v1';
  const note = book.querySelector('#case-storage');
  const answers = new Map();
  try {
    const saved = JSON.parse(sessionStorage.getItem(key) || '{}');
    for (const step of steps) {
      if (typeof saved?.[step.id] === 'string') answers.set(step.id, saved[step.id]);
    }
    note.textContent = '本标签页暂存答题进度，回看文章后可以接着答。';
  } catch (_) {}
  function remember() {
    try {
      if (answers.size) sessionStorage.setItem(key, JSON.stringify(Object.fromEntries(answers)));
      else sessionStorage.removeItem(key);
    } catch (_) {
      note.textContent = '浏览器无法暂存进度，选择只在本页生效。';
    }
  }
  function show(moveFocus) {
    const index = Math.max(0, links.findIndex(link => link.hash === location.hash));
    steps.forEach((step, i) => {
      step.hidden = i !== index;
      if (i === index) links[i].setAttribute('aria-current', 'step');
      else links[i].removeAttribute('aria-current');
    });
    if (moveFocus) {
      steps[index].focus({preventScroll:true});
      // The initial fragment jump can follow the deferred script. Keep every step visible.
      requestAnimationFrame(() => nav.scrollIntoView({block:'start',behavior:'instant'}));
    }
  }
  function progress() {
    const correct = [...selections.values()].filter(Boolean).length;
    const next = steps.findIndex(step => !selections.get(step));
    footer.querySelector('p').textContent = '已答 ' + selections.size + ' / ' + steps.length + '，答对 ' + correct + ' 题。';
    const review = footer.querySelector('a');
    review.hidden = next === -1 || !selections.size;
    footer.querySelector('button').disabled = !selections.size;
    if (next === -1) footer.querySelector('p').textContent += ' 全部答对，练习完成。';
    if (next >= 0) {
      review.textContent = (selections.has(steps[next]) ? '复习' : '去答') + '第 ' + (next + 1) + ' 题';
      review.href = links[next].hash;
    }
    steps.forEach((step, i) => {
      const result = selections.has(step) ? (selections.get(step) ? '已答对' : '待复习') : '';
      links[i].querySelector('span').textContent = result;
    });
  }
  steps.forEach((step, i) => {
    links[i].append(document.createElement('span'));
    const feedback = step.querySelector('.case-feedback');
    const group = step.querySelector('.case-options');
    group.querySelectorAll('details').forEach(detail => {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = detail.querySelector('summary').textContent;
      button.setAttribute('aria-pressed', 'false');
      function choose() {
        group.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
        const correct = detail.hasAttribute('data-correct');
        selections.set(step, correct);
        feedback.replaceChildren(detail.querySelector('p').cloneNode(true));
        feedback.classList.toggle('retry', !correct);
      }
      button.addEventListener('click', () => {
        choose();
        answers.set(step.id, button.textContent);
        remember();
        progress();
      });
      options.push(button);
      detail.replaceWith(button);
      if (answers.get(step.id) === button.textContent) choose();
    });
  });
  footer.querySelector('button').addEventListener('click', () => {
    selections.clear();
    answers.clear();
    remember();
    options.forEach(button => button.setAttribute('aria-pressed', 'false'));
    book.querySelectorAll('.case-feedback').forEach(node => node.replaceChildren());
    progress();
    if (location.hash === links[0].hash) show(true);
    else location.hash = links[0].hash;
  });
  footer.hidden = false;
  window.addEventListener('hashchange', () => show(true));
  progress();
  show(!!location.hash);
})();
