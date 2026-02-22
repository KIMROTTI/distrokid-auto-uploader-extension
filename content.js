function isVisible(el) {
  return !!(el && el.offsetParent !== null);
}

function normalizeTitle(filename, rule) {
  const base = filename.replace(/\.[^/.]+$/, '');
  if (rule === 'basename_spaces') {
    return base.replace(/[._-]+/g, ' ').replace(/\s+/g, ' ').trim();
  }
  return base.trim();
}

function dispatchEvents(el) {
  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}

function setValueIfEmpty(el, value) {
  if (!el) return false;
  if (el.value && el.value.trim() !== '') return false;
  el.value = value;
  dispatchEvents(el);
  return true;
}

function setValueForce(el, value) {
  if (!el) return false;
  el.value = value;
  dispatchEvents(el);
  return true;
}

function setFileInput(el, file) {
  if (!el || !file) return false;
  const dt = new DataTransfer();
  dt.items.add(file);
  el.files = dt.files;
  el.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function getTrackTitleInputs() {
  const all = Array.from(document.querySelectorAll('.uploadFileTitle'));
  return all
    .filter(isVisible)
    .map(el => ({
      el,
      tracknum: Number(el.getAttribute('tracknum'))
    }))
    .filter(t => Number.isFinite(t.tracknum))
    .sort((a, b) => a.tracknum - b.tracknum);
}

function getTrackFileInput(tracknum) {
  return (
    document.querySelector(`input.trackupload[tracknum="${tracknum}"]`) ||
    document.querySelector(`#js-track-upload-${tracknum}`)
  );
}

function getComposerInput(tracknum) {
  return document.querySelector(`.uploadFileComposer[tracknum="${tracknum}"]`);
}

function getSongwriterInputs(tracknum) {
  return {
    first: document.querySelector(`.songwriter_real_name_first[tracknum="${tracknum}"]`),
    middle: document.querySelector(`.songwriter_real_name_middle[tracknum="${tracknum}"]`),
    last: document.querySelector(`.songwriter_real_name_last[tracknum="${tracknum}"]`)
  };
}

function setTrackCount(count) {
  const select = document.getElementById('howManySongsOnThisAlbum');
  if (!select) return false;
  select.value = String(count);
  select.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}

function waitForTracks(count, timeoutMs = 10000) {
  return new Promise(resolve => {
    const start = Date.now();

    const check = () => {
      const tracks = getTrackTitleInputs();
      if (tracks.length >= count) {
        resolve(tracks);
        return true;
      }
      if (Date.now() - start > timeoutMs) {
        resolve(tracks);
        return true;
      }
      return false;
    };

    if (check()) return;

    const observer = new MutationObserver(() => {
      if (check()) observer.disconnect();
    });

    observer.observe(document.body, { childList: true, subtree: true });
  });
}

function splitName(full) {
  const trimmed = full.trim();
  if (!trimmed) return { first: '', middle: '', last: '' };
  const parts = trimmed.split(/\s+/);
  if (parts.length === 1) {
    return { first: parts[0], middle: '', last: '' };
  }
  if (parts.length === 2) {
    return { first: parts[0], middle: '', last: parts[1] };
  }
  return {
    first: parts[0],
    middle: parts.slice(1, -1).join(' '),
    last: parts[parts.length - 1]
  };
}

function createFilePicker() {
  const input = document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  input.accept = 'audio/*,.wav,.mp3,.m4a,.flac,.aif,.aiff,.wma,.mp4,.ogg,.aac';
  input.setAttribute('webkitdirectory', '');
  input.style.position = 'fixed';
  input.style.left = '-9999px';
  input.style.top = '-9999px';
  document.body.appendChild(input);
  return input;
}

async function applyToPage(files, payload) {
  const { composer, autoCount, titleRule } = payload;

  if (autoCount) {
    setTrackCount(files.length);
  }

  const tracks = await waitForTracks(files.length);
  const appliedTracks = Math.min(files.length, tracks.length);

  for (let i = 0; i < appliedTracks; i += 1) {
    const { el, tracknum } = tracks[i];
    const file = files[i];
    const title = normalizeTitle(file?.name || '', titleRule);

    if (title) setValueForce(el, title);

    if (file) {
      const fileInput = getTrackFileInput(tracknum);
      if (fileInput) setFileInput(fileInput, file);
    }

    if (composer) {
      const composerInput = getComposerInput(tracknum);
      setValueIfEmpty(composerInput, composer);

      const nameParts = splitName(composer);
      const songwriterInputs = getSongwriterInputs(tracknum);
      setValueIfEmpty(songwriterInputs.first, nameParts.first || composer);
      setValueIfEmpty(songwriterInputs.middle, nameParts.middle);
      setValueIfEmpty(songwriterInputs.last, nameParts.last);
    }
  }

  return appliedTracks;
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg?.type !== 'DK_AUTO_APPLY') return;

  const picker = createFilePicker();

  picker.addEventListener('change', async () => {
    try {
      const files = Array.from(picker.files || []);
      picker.remove();
      if (files.length === 0) {
        sendResponse({ ok: false, error: 'No files selected.' });
        return;
      }
      // Preserve folder order by sorting on relative path when available.
      const sorted = files.slice().sort((a, b) => {
        const aKey = a.webkitRelativePath || a.name;
        const bKey = b.webkitRelativePath || b.name;
        return aKey.localeCompare(bKey, undefined, { numeric: true, sensitivity: 'base' });
      });
      const applied = await applyToPage(sorted, msg.payload);
      sendResponse({ ok: true, applied });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message || String(err) });
    }
  }, { once: true });

  picker.click();
  return true;
});
