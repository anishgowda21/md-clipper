chrome.action.onClicked.addListener((tab) => {
  console.log("Toolbar icon clicked on the tab:", tab.id, tab.url);
});
