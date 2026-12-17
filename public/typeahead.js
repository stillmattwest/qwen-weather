/**
 * Typeahead search for the location selector. Vanilla JS, no dependencies:
 * debounces the search box, queries the server endpoint, and renders a
 * dropdown of matching U.S. locations. Picking a suggestion navigates to
 * /?lat=&lon=&name= so the selection is shareable and survives reloads.
 */
(function () {
  const input = document.getElementById("location-search");
  const results = document.getElementById("search-results");
  const errorEl = document.getElementById("search-error");
  if (!input || !results || !errorEl) return;

  const DEBOUNCE_MS = 250;
  const MIN_CHARS = 2;
  let timer = null;
  let controller = null;
  let lastQuery = "";

  function showError(message) {
    errorEl.textContent = message;
    errorEl.hidden = false;
  }

  function hideError() {
    errorEl.textContent = "";
    errorEl.hidden = true;
  }

  function hideResults() {
    results.hidden = true;
    results.replaceChildren();
  }

  function selectSuggestion(href) {
    window.location.assign(href);
  }

  function renderResults(list) {
    results.replaceChildren();
    for (const item of list) {
      const option = document.createElement("li");
      option.className = "search-result";
      option.setAttribute("role", "option");
      const link = document.createElement("a");
      link.className = "search-result-link";
      link.href = `/?lat=${item.latitude}&lon=${item.longitude}&name=${encodeURIComponent(item.name)}`;
      link.textContent = item.name;
      link.addEventListener("click", (event) => {
        event.preventDefault();
        selectSuggestion(link.href);
      });
      option.appendChild(link);
      results.appendChild(option);
    }
    results.hidden = list.length === 0;
    if (list.length === 0) {
      showError("No matching locations found. Try a different name.");
    }
  }

  async function search(query) {
    if (controller) controller.abort();
    controller = new AbortController();
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(query)}`, {
        signal: controller.signal,
      });
      const data = await res.json();
      if (data.error) {
        hideResults();
        showError(data.error);
        return;
      }
      hideError();
      renderResults(data.results ?? []);
    } catch {
      hideResults();
      showError("Location search is unavailable right now. Please try again.");
    }
  }

  input.addEventListener("input", () => {
    const query = input.value.trim();
    if (query.length < MIN_CHARS) {
      hideResults();
      hideError();
      return;
    }
    if (query === lastQuery) return;
    lastQuery = query;
    clearTimeout(timer);
    timer = setTimeout(() => search(query), DEBOUNCE_MS);
  });

  input.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      hideResults();
      hideError();
    }
  });
})();
