const releaseLinks = {
  code: "",
  tweet: "",
  arxiv: ""
};

for (const link of document.querySelectorAll('[data-release]')) {
  const value = releaseLinks[link.dataset.release]?.trim();
  if (!value) continue;
  let url;
  try { url = new URL(value); } catch { continue; }
  if (url.protocol !== 'https:') continue;
  link.href = url.href;
  link.removeAttribute('aria-disabled');
  link.removeAttribute('title');
}
