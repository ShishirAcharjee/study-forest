// Runs before first paint so Chrome sizes the popup correctly.
if (new URLSearchParams(location.search).get('view') === 'popup') document.documentElement.classList.add('popup');
