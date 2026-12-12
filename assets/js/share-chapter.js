document.querySelectorAll('[data-copy-article]').forEach(button => {
  button.hidden = false
  let timer
  button.addEventListener('click', async () => {
    const url = button.dataset.copyArticle
    try {
      await navigator.clipboard.writeText(url)
      button.textContent = '链接已复制'
      clearTimeout(timer)
      timer = setTimeout(() => { button.textContent = '分享' }, 2400)
    } catch {
      window.prompt('复制文章链接', url)
    }
  })
})
