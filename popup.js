const toggleBtn = document.getElementById('toggle-edit');
const clearBtn = document.getElementById('clear-page');
const status = document.getElementById('status');


async function getActiveTab() {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    return tabs[0];
}


toggleBtn.addEventListener('click', async () => {
    const tab = await getActiveTab();
    chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
            window.__PC_TOGGLE = !window.__PC_TOGGLE;
            window.dispatchEvent(new CustomEvent('pc-toggle', { detail: window.__PC_TOGGLE }));
        }
    });
});


clearBtn.addEventListener('click', async () => {
    const tab = await getActiveTab();
    chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
            const key = 'pc:' + location.origin + location.pathname;
            chrome.storage.local.remove(key, () => {
                window.dispatchEvent(new CustomEvent('pc-clear', { detail: key }));
                alert('Cleared all saved changes for this page.');
            });
        }
    });
});


// update a status from the page when content script replies
chrome.runtime.onMessage.addListener((m) => {
    if (m && m.pcStatus) status.textContent = m.pcStatus;
});