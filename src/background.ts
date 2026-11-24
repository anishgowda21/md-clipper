chrome.action.onClicked.addListener(async (tab) => {
  if (tab.id === undefined) return;

  try {
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => ({
        title: document.title,
        htmlLength: document.documentElement.outerHTML.length,
      }),
    });

    console.log("Page info:", injection?.result);
  } catch (error) {
    console.error("Injection failed:", error);
  }
});
