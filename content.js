; (function () {
    if (window.__PC_LOADED) return; // avoid double load
    window.__PC_LOADED = true;

    const STORAGE_KEY = 'pc:' + location.origin + location.pathname;

    let selectedEl = null;
    let toolbar = null;
    let dragging = false;
    let dragStart = null;
    let startTransform = { x: 0, y: 0 };
    let resizeHandles = [];

    function createToolbar() {
        toolbar = document.createElement('div');
        toolbar.id = 'pc-toolbar';
        toolbar.innerHTML = `
  <div class="pc-handle" id="pc-drag-handle" title="Move popup"></div>
  <button class="pc-mini-btn" id="pc-edit-text">Edit</button>
  <button class="pc-mini-btn" id="pc-delete">Delete</button>
  <button class="pc-mini-btn" id="pc-reset">Reset</button>
  <button class="pc-mini-btn" id="pc-font-increase">A+</button>
  <button class="pc-mini-btn" id="pc-font-decrease">A-</button>
  <button class="pc-mini-btn" id="pc-center-h">Center H</button>
  <button class="pc-mini-btn" id="pc-center-v">Center V</button>
  <input type="color" id="pc-bgcol" class="pc-color-input" title="Background color">
  <input type="color" id="pc-tcol" class="pc-color-input" title="Text color">
  <select id="pc-font-sel">
    <option value="">Font</option>
    <option value="Arial">Arial</option>
    <option value="Times New Roman">Times New Roman</option>
    <option value="Courier New">Courier New</option>
    <option value="Georgia">Georgia</option>
  </select>
  <button class="pc-mini-btn" id="pc-save-now">Save</button>
`;


        document.body.appendChild(toolbar);

        // event wiring
        document.getElementById('pc-reset').addEventListener('click', resetSelected);
        document.getElementById('pc-edit-text').addEventListener('click', toggleContentEditable);
        document.getElementById('pc-delete').addEventListener('click', deleteSelected);
        document.getElementById('pc-bgcol').addEventListener('input', (e) => setStyleProp('background', e.target.value));
        document.getElementById('pc-tcol').addEventListener('input', (e) => setStyleProp('color', e.target.value));
        document.getElementById('pc-font-sel').addEventListener('change', (e) => setStyleProp('fontFamily', e.target.value));
        document.getElementById('pc-save-now').addEventListener('click', saveAllChanges);
        document.getElementById('pc-center-h').addEventListener('click', () => {
            if (!selectedEl) return;
            selectedEl.style.textAlign = 'center';
            saveChangeFor(selectedEl);
        });

        document.getElementById('pc-center-v').addEventListener('click', () => {
            if (!selectedEl) return;
            selectedEl.style.display = 'flex';
            selectedEl.style.justifyContent = 'center';
            selectedEl.style.alignItems = 'center';
            saveChangeFor(selectedEl);
        });
        document.getElementById('pc-font-increase').addEventListener('click', () => {
            if (!selectedEl) return;
            const style = window.getComputedStyle(selectedEl);
            const currentSize = parseFloat(style.fontSize) || 16;
            selectedEl.style.fontSize = (currentSize + 2) + 'px';
            saveChangeFor(selectedEl);
        });

        document.getElementById('pc-font-decrease').addEventListener('click', () => {
            if (!selectedEl) return;
            const style = window.getComputedStyle(selectedEl);
            const currentSize = parseFloat(style.fontSize) || 16;
            selectedEl.style.fontSize = Math.max(6, currentSize - 2) + 'px';
            saveChangeFor(selectedEl);
        });

        // toolbar drag
        const dh = document.getElementById('pc-drag-handle');
        dh.addEventListener('mousedown', startPopupDrag);
        window.addEventListener('mouseup', stopPopupDrag);
        window.addEventListener('mousemove', onPopupDrag);

        // element drag
        window.addEventListener('mousedown', startElementDrag, true);
        window.addEventListener('mouseup', stopElementDrag);
        window.addEventListener('mousemove', onElementDrag);
    }

    /* --- Element dragging --- */
    function startElementDrag(e) {
        if (!selectedEl) return;
        if (toolbar && toolbar.contains(e.target)) return;

        if (e.target === selectedEl) {
            dragging = true;
            dragStart = { x: e.clientX, y: e.clientY };
            selectedEl.style.zIndex = '9999';
            const tf = parseTransform(selectedEl.style.transform);
            startTransform = { x: tf.x, y: tf.y };
            e.preventDefault();
        }
    }
    function stopElementDrag() {
        if (!dragging) return;
        dragging = false;
        if (selectedEl) saveChangeFor(selectedEl);
    }
    function onElementDrag(e) {
        if (!dragging || !selectedEl) return;
        const dx = e.clientX - dragStart.x;
        const dy = e.clientY - dragStart.y;
        const nx = startTransform.x + dx;
        const ny = startTransform.y + dy;
        selectedEl.style.transform = `translate(${nx}px, ${ny}px)`;
        if (resizeHandles.length) updateHandlesPosition();
    }

    /* --- Toolbar dragging --- */
    let popupDragging = false;
    let popupStart = null;
    let popupStartPos = { x: 0, y: 0 };

    function startPopupDrag(e) {
        popupDragging = true;
        popupStart = { x: e.clientX, y: e.clientY };
        const rect = toolbar.getBoundingClientRect();
        popupStartPos = { x: rect.left + window.scrollX, y: rect.top + window.scrollY };
        e.preventDefault();
    }
    function stopPopupDrag() {
        popupDragging = false;
    }
    function onPopupDrag(e) {
        if (!popupDragging) return;
        const dx = e.clientX - popupStart.x;
        const dy = e.clientY - popupStart.y;
        toolbar.style.left = popupStartPos.x + dx + 'px';
        toolbar.style.top = popupStartPos.y + dy + 'px';
        toolbar.style.position = 'absolute';
    }

    function parseTransform(t) {
        if (!t) return { x: 0, y: 0 };
        const m = t.match(/translate\(([-0-9.]+)px,\s*([-0-9.]+)px\)/);
        if (m) return { x: parseFloat(m[1]), y: parseFloat(m[2]) };
        return { x: 0, y: 0 };
    }

    function toggleContentEditable() {
        if (!selectedEl) return;

        if (selectedEl.isContentEditable) {
            selectedEl.contentEditable = 'false';
            saveChangeFor(selectedEl);
        } else {
            selectedEl.contentEditable = 'true';
            selectedEl.focus();

            // Save original text in storage if not yet saved
            const path = cssPath(selectedEl);
            if (!path) return;
            loadStorage((data) => {
                data = data || {};
                data[path] = data[path] || {};
                if (!data[path].originalText) {
                    data[path].originalText = selectedEl.innerText;
                    chrome.storage.local.set({ [STORAGE_KEY]: data });
                }
            });

            const range = document.createRange();
            range.selectNodeContents(selectedEl);
            range.collapse(false);
            const sel = window.getSelection();
            sel.removeAllRanges();
            sel.addRange(range);
        }
    }

    function deleteSelected() {
        if (!selectedEl) return;
        const path = cssPath(selectedEl);
        loadStorage((data) => {
            data = data || {};
            data[path] = data[path] || {};
            data[path].removed = true;
            chrome.storage.local.set({ [STORAGE_KEY]: data });
            selectedEl.remove();
            selectedEl = null;
            hideToolbar();
        });
    }

    function resizeSelected(dw, dh) {
        if (!selectedEl) return;
        const rect = selectedEl.getBoundingClientRect();
        const style = window.getComputedStyle(selectedEl);
        let w = parseFloat(style.width) || rect.width;
        let h = parseFloat(style.height) || rect.height;
        w = Math.max(10, w + dw);
        h = Math.max(10, h + dh);
        selectedEl.style.width = w + 'px';
        selectedEl.style.height = h + 'px';
        saveChangeFor(selectedEl);
    }

    function setStyleProp(prop, value) {
        if (!selectedEl) return;
        if (prop === 'background') selectedEl.style.background = value;
        else if (prop === 'color') selectedEl.style.color = value;
        else if (prop === 'fontFamily') selectedEl.style.fontFamily = value;
        saveChangeFor(selectedEl);
    }

    function showToolbarFor(el) {
        if (!toolbar) createToolbar();
        selectedEl = el;
        document.querySelectorAll('.pc-selected-outline').forEach(n => n.classList.remove('pc-selected-outline'));
        el.classList.add('pc-selected-outline');

        const r = el.getBoundingClientRect();
        toolbar.style.top = Math.max(6, r.top + window.scrollY - toolbar.offsetHeight - 8) + 'px';
        toolbar.style.left = Math.max(6, r.left + window.scrollX) + 'px';

        const bg = rgbToHex(window.getComputedStyle(el).backgroundColor) || '#ffffff';
        const fg = rgbToHex(window.getComputedStyle(el).color) || '#000000';
        document.getElementById('pc-bgcol').value = bg;
        document.getElementById('pc-tcol').value = fg;

        addResizeHandles(el)
    }

    function hideToolbar() {
        if (!toolbar) return;
        toolbar.style.top = '-9999px';
        toolbar.style.left = '-9999px';
        document.querySelectorAll('.pc-selected-outline').forEach(n => n.classList.remove('pc-selected-outline'));
        removeResizeHandles()
    }

    let editMode = false;
    function enableEditMode(v) {
        editMode = !!v;
        if (editMode) window.addEventListener('click', onPageClick, true);
        else {
            window.removeEventListener('click', onPageClick, true);
            hideToolbar();
        }
        chrome.runtime.sendMessage({ pcStatus: editMode ? 'Edit mode ON' : 'Edit mode OFF' });
    }

    function onPageClick(e) {
        if (toolbar && toolbar.contains(e.target)) return;
        e.preventDefault();
        e.stopPropagation();
        showToolbarFor(e.target);
    }

    function cssPath(el) {
        if (!(el instanceof Element)) return null;
        const stack = [];
        while (el.parentNode != null) {
            let sibCount = 0;
            let sibIndex = 0;
            for (let i = 0; i < el.parentNode.childNodes.length; i++) {
                const node = el.parentNode.childNodes[i];
                if (node.nodeType === 1 && node.nodeName === el.nodeName) {
                    if (node === el) sibIndex = ++sibCount;
                    else sibCount++;
                }
            }
            const nodeName = el.nodeName.toLowerCase();
            if (el.id) {
                stack.unshift(nodeName + '#' + el.id);
                break;
            } else if (sibCount > 1) stack.unshift(nodeName + ':nth-of-type(' + sibIndex + ')');
            else stack.unshift(nodeName);
            el = el.parentNode;
        }
        return stack.join(' > ');
    }

    function queryByCssPath(path) {
        try { return document.querySelector(path); } catch { return null; }
    }

    function saveChangeFor(el) {
        const path = cssPath(el);
        if (!path) return;
        loadStorage((data) => {
            data = data || {};
            data[path] = data[path] || {};
            data[path].styles = data[path].styles || {};
            ['width', 'height', 'background', 'color', 'fontFamily', 'transform', 'fontSize', 'textAlign', 'display', 'justifyContent', 'alignItems'].forEach(k => {
                if (el.style[k]) data[path].styles[k] = el.style[k];
                else if (data[path].styles[k]) delete data[path].styles[k];
            });
            if (el.isContentEditable || el.innerText !== undefined) data[path].text = el.innerText || '';
            chrome.storage.local.set({ [STORAGE_KEY]: data });
        });
    }

    function loadStorage(cb) {
        chrome.storage.local.get(STORAGE_KEY, (res) => cb(res[STORAGE_KEY]));
    }

    function saveAllChanges() {
        if (selectedEl) saveChangeFor(selectedEl);
        hideToolbar();
    }

    function restoreAll() {
        loadStorage((data) => {
            if (!data) return;
            Object.keys(data).forEach(path => {
                const info = data[path];
                const node = queryByCssPath(path);
                if (info.removed) { if (node) node.remove(); return; }
                if (!node) return;
                if (info.styles) Object.keys(info.styles).forEach(k => node.style[k] = info.styles[k]);
                if (info.text) node.innerText = info.text;
            });
        });
    }

    function rgbToHex(rgb) {
        if (!rgb) return null;
        const m = rgb.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!m) return null;
        return '#' + [1, 2, 3].map(i => parseInt(m[i]).toString(16).padStart(2, '0')).join('');
    }

    window.addEventListener('pc-toggle', (e) => enableEditMode(e.detail));
    window.addEventListener('keydown', async (ev) => {
        if (ev.ctrlKey && ev.shiftKey && ev.key.toLowerCase() === 'e') {
            enableEditMode(!editMode);
            window.__PC_TOGGLE = editMode;
        }
        if (ev.ctrlKey && ev.shiftKey && ev.key.toLowerCase() === 'r') {
            const key = 'pc:' + location.origin + location.pathname;
            chrome.storage.local.remove(key, () => {
                window.dispatchEvent(new CustomEvent('pc-clear', { detail: key }));
                alert('Cleared all saved changes for this page.');
            });
        }
    });

    function resetSelected() {
        if (!selectedEl) return;
        const path = cssPath(selectedEl);
        if (!path) return;

        loadStorage((data) => {
            data = data || {};
            if (data[path] && data[path].originalText) {
                selectedEl.innerText = data[path].originalText;
            }

            // reset styles
            selectedEl.style.width = '';
            selectedEl.style.height = '';
            selectedEl.style.background = '';
            selectedEl.style.color = '';
            selectedEl.style.fontFamily = '';
            selectedEl.style.fontSize = '';
            selectedEl.style.transform = '';
            selectedEl.contentEditable = 'false';

            // remove saved changes for this element
            if (data[path]) {
                delete data[path].styles;
                delete data[path].text;
                chrome.storage.local.set({ [STORAGE_KEY]: data });
            }

            // update toolbar inputs
            const bg = rgbToHex(window.getComputedStyle(selectedEl).backgroundColor) || '#ffffff';
            const fg = rgbToHex(window.getComputedStyle(selectedEl).color) || '#000000';
            document.getElementById('pc-bgcol').value = bg;
            document.getElementById('pc-tcol').value = fg;
            document.getElementById('pc-font-sel').value = '';
        });
    }

    function addResizeHandles(el) {
        removeResizeHandles(); // remove old handles first
        const positions = ['nw', 'ne', 'sw', 'se'];
        resizeHandles = positions.map(pos => {
            const handle = document.createElement('div');
            handle.className = 'pc-resize-handle pc-resize-' + pos;
            handle.dataset.pos = pos;
            document.body.appendChild(handle);
            positionHandle(el, handle, pos);
            handle.addEventListener('mousedown', startHandleDrag);
            return handle;
        });
    }

    function positionHandle(el, handle, pos) {
        const rect = el.getBoundingClientRect();
        handle.style.position = 'absolute';
        handle.style.width = handle.style.height = '10px';
        handle.style.background = '#000';
        handle.style.cursor = pos + '-resize';
        switch (pos) {
            case 'nw':
                handle.style.left = rect.left - 5 + 'px';
                handle.style.top = rect.top - 5 + 'px';
                break;
            case 'ne':
                handle.style.left = rect.right - 5 + 'px';
                handle.style.top = rect.top - 5 + 'px';
                break;
            case 'sw':
                handle.style.left = rect.left - 5 + 'px';
                handle.style.top = rect.bottom - 5 + 'px';
                break;
            case 'se':
                handle.style.left = rect.right - 5 + 'px';
                handle.style.top = rect.bottom - 5 + 'px';
                break;
        }
    }

    function removeResizeHandles() {
        resizeHandles.forEach(h => h.remove());
        resizeHandles = [];
    }

    // Dragging logic
    let resizing = false;
    let currentHandle = null;
    let startRect = null;
    let startMouse = null;

    function startHandleDrag(e) {
        e.stopPropagation();
        resizing = true;
        currentHandle = e.target;
        startRect = selectedEl.getBoundingClientRect();
        startMouse = { x: e.clientX, y: e.clientY };
        window.addEventListener('mousemove', onHandleDrag);
        window.addEventListener('mouseup', stopHandleDrag);
    }

    function onHandleDrag(e) {
        if (!resizing || !selectedEl) return;
        let dx = e.clientX - startMouse.x;
        let dy = e.clientY - startMouse.y;

        let newW = startRect.width;
        let newH = startRect.height;

        const pos = currentHandle.dataset.pos;
        if (pos.includes('e')) newW = Math.max(10, startRect.width + dx);
        if (pos.includes('s')) newH = Math.max(10, startRect.height + dy);
        if (pos.includes('w')) {
            newW = Math.max(10, startRect.width - dx);
            selectedEl.style.left = startRect.left + dx + 'px';
        }
        if (pos.includes('n')) {
            newH = Math.max(10, startRect.height - dy);
            selectedEl.style.top = startRect.top + dy + 'px';
        }

        selectedEl.style.width = newW + 'px';
        selectedEl.style.height = newH + 'px';
        updateHandlesPosition();
        saveChangeFor(selectedEl);

    }

    function stopHandleDrag() {
        resizing = false;
        currentHandle = null;
        window.removeEventListener('mousemove', onHandleDrag);
        window.removeEventListener('mouseup', stopHandleDrag);
        addResizeHandles(selectedEl)
    }

    function updateHandlesPosition() {
        resizeHandles.forEach(h => positionHandle(selectedEl, h, h.dataset.pos));
    }

    chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
        if (msg.action === "toggle-edit") {
            window.__PC_TOGGLE = !window.__PC_TOGGLE;
            window.dispatchEvent(new CustomEvent("pc-toggle", { detail: window.__PC_TOGGLE }));
            chrome.runtime.sendMessage({ pcStatus: window.__PC_TOGGLE ? "Edit mode ON" : "Edit mode OFF" });
        }

        if (msg.action === "clear-page") {
            const key = "pc:" + location.origin + location.pathname;
            chrome.storage.local.remove(key, () => {
                window.dispatchEvent(new CustomEvent("pc-clear", { detail: key }));
                alert("Cleared all saved changes for this page.");
            });
        }
    });

    restoreAll();
    const badge = document.createElement('div');
    badge.id = 'pc-badge';
    badge.style.whiteSpace = 'pre';
    badge.textContent = 'Ctrl+Shift+E = toggle editor\nCtrl+Shift+R = refresh to original';
    document.body.appendChild(badge);

})();