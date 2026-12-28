(() => {
  const panel = document.getElementById('retrieval-demo');
  const { questions, methods, fragments } = JSON.parse(document.getElementById('retrieval-data').textContent);
  const field = name => panel.querySelector('#demo-' + name);
  const strategy = field('method');
  const query = field('query');
  for (const m of methods) strategy.add(new Option(m.label, m.id));
  for (const q of questions) query.add(new Option(q.label, q.id));

  for (const {k} of methods[0].summary) {
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = 'demo-limit';
    input.value = k;
    input.checked = k === 1;
    const label = document.createElement('label');
    label.append(input, String(k));
    field('limits').append(label);
  }
  const row = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };

  function render() {
    const method = methods.find(item => item.id === strategy.value);
    const q = questions.find(item => item.id === query.value);
    const k = Number(panel.querySelector('input:checked').value);
    const scores = method.summary.find(item => item.k === k);
    field('recall').textContent = scores.recall;
    field('complete').textContent = scores.complete;
    field('mrr').textContent = scores.mrr.toFixed(3);
    field('original').textContent = q.query;

    const hits = method.rankings[q.id].slice(0,k);
    const found = new Set(hits.flatMap(hit => hit.hits));
    const note = q.id === 'no_access' ? '当前角色看不到内部文档。试试同一问题的内部版本。' :
      '这批资料没有标注答案。即使有相似片段，也不能据此推断补办期限。';
    field('conclusion').textContent = q.gold.length
      ? '本题找到 ' + found.size + ' / ' + q.gold.length + ' 处证据。' +
        (found.size === q.gold.length ? '证据齐全。' : k < method.summary.length ? '增大 K，再看缺少的部分。' : '换一种切片方式再比较。')
      : note;
    field('gold').replaceChildren(...q.gold.map((text,i) => {
      const rank = hits.findIndex(hit => hit.hits.includes(i));
      const item = row('div','');
      const status = row('b', rank < 0 ? '未找到' : '第 ' + (rank + 1) + ' 条');
      if (rank < 0) status.className = 'unmatched';
      const source = row('span',text);
      source.lang = 'en';
      item.append(status,source);
      return item;
    }));
    field('hits').replaceChildren(...hits.map((hit,i) => {
      const card = row('div','');
      const caption = row('b',(i+1) + ' · ' + hit.ref + ' · ' + hit.score.toFixed(4));
      const source = row('div',fragments[hit.ref]);
      source.lang = 'en';
      card.append(caption,source);
      return card;
    }));
  }
  panel.addEventListener('change',render);
  render();
  field('ui').hidden = false;
})();
