const toggleBtn = document.getElementById('toggle-edit');
const clearBtn = document.getElementById('clear-page');
const status = document.getElementById('status');

// Helper: get active tab ID
async function getActiveTabId() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    return tab.id;
}

// Toggle edit mode
toggleBtn.addEventListener('click', async () => {
    const tabId = await getActiveTabId();
    chrome.tabs.sendMessage(tabId, { action: "toggle-edit" });
});

// Clear changes
clearBtn.addEventListener('click', async () => {
    const tabId = await getActiveTabId();
    chrome.tabs.sendMessage(tabId, { action: "clear-page" });
});

// Receive updates from content script
chrome.runtime.onMessage.addListener((m) => {
    if (m && m.pcStatus) {
        status.textContent = m.pcStatus;
    }
});
