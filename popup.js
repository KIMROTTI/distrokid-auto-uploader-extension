const composerInput = document.getElementById('composer');
const titleRule = document.getElementById('titleRule');
const autoCount = document.getElementById('autoCount');
const applyBtn = document.getElementById('apply');
const statusEl = document.getElementById('status');

function setStatus(msg) {
  statusEl.textContent = msg;
}

applyBtn.addEventListener('click', async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab || !tab.id) {
    setStatus('No active tab found.');
    return;
  }
  if (!/https:\/\/distrokid\.com\//.test(tab.url || '')) {
    setStatus('Open DistroKid upload page first.');
    return;
  }

  setStatus('Waiting for file selection on the page...');

  const payload = {
    composer: composerInput.value.trim(),
    autoCount: autoCount.checked,
    titleRule: titleRule.value
  };

  chrome.tabs.sendMessage(tab.id, { type: 'DK_AUTO_APPLY', payload }, (resp) => {
    if (chrome.runtime.lastError) {
      setStatus('Failed to reach the page. Refresh DistroKid and try again.');
      return;
    }
    if (!resp || !resp.ok) {
      setStatus(resp?.error || 'Failed to apply.');
      return;
    }
    setStatus(`Applied to ${resp.applied} tracks.`);
  });
});
